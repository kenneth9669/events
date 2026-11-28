import React, { useState, useEffect } from 'react';
import { Dialog } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import {
  APPROVED_TRADITIONAL_SPORTS,
  APPROVED_ESPORTS,
  APPROVED_TOURNAMENT_FORMATS,
  validateTournamentData,
  getDisciplineCategory,
  type TournamentFormData,
  type TournamentRow,
} from '../../lib/tournaments-service';
import { fetchVenuesList } from '../../lib/events-service';
import { getOrCreateVenue, resolveVenueInfo } from '../../lib/scheduling-service';
import type { TournamentFormat } from '../../types/database';
import { Trophy, Calendar, MapPin, AlertCircle, FileText, Gamepad2, Award } from 'lucide-react';

export interface TournamentFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: TournamentFormData) => Promise<{ success: boolean; error?: string }>;
  tournamentToEdit?: TournamentRow | null;
}

export const TournamentFormModal: React.FC<TournamentFormModalProps> = ({
  isOpen,
  onClose,
  onSave,
  tournamentToEdit,
}) => {
  const isEditing = Boolean(tournamentToEdit);

  const [title, setTitle] = useState('');
  const [disciplineType, setDisciplineType] = useState<'sports' | 'esports'>('sports');
  const [sportType, setSportType] = useState<string>(APPROVED_TRADITIONAL_SPORTS[0]);
  const [format, setFormat] = useState<TournamentFormat>('single_elimination');
  const [rules, setRules] = useState('');
  const [venueId, setVenueId] = useState<string | null>(null);
  const [venueInput, setVenueInput] = useState<string>('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [qualificationSlots, setQualificationSlots] = useState<number>(0);
  const [publicationStatus, setPublicationStatus] = useState<'draft' | 'published'>('draft');
  const [status, setStatus] = useState<'upcoming' | 'ongoing' | 'completed' | 'cancelled'>('upcoming');

  const [venues, setVenues] = useState<Array<{ id: string; name: string; address: string }>>([]);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState<string | null>(null);

  useEffect(() => {
    fetchVenuesList().then((list) => setVenues(list));
  }, []);

  useEffect(() => {
    if (tournamentToEdit) {
      setTitle(tournamentToEdit.title);
      const cat = getDisciplineCategory(tournamentToEdit.sport_type);
      setDisciplineType(cat);
      setSportType(tournamentToEdit.sport_type);
      setFormat(tournamentToEdit.format);
      setRules(tournamentToEdit.rules || '');
      setVenueId(tournamentToEdit.venue_id || null);
      if (tournamentToEdit.venue_id) {
        const found = venues.find((v) => v.id === tournamentToEdit.venue_id);
        setVenueInput(found ? found.name : resolveVenueInfo(tournamentToEdit.venue_id).name);
      } else {
        setVenueInput('');
      }
      setStartDate(tournamentToEdit.start_date);
      setEndDate(tournamentToEdit.end_date || '');
      setQualificationSlots(tournamentToEdit.qualification_slots);
      setPublicationStatus(tournamentToEdit.publication_status);
      setStatus(tournamentToEdit.status);
    } else {
      const now = new Date();
      now.setDate(now.getDate() + 7);
      const startStr = now.toISOString().slice(0, 10);
      now.setDate(now.getDate() + 3);
      const endStr = now.toISOString().slice(0, 10);

      setTitle('');
      setDisciplineType('sports');
      setSportType(APPROVED_TRADITIONAL_SPORTS[0]);
      setFormat('single_elimination');
      setRules('');
      setVenueId(null);
      setVenueInput('');
      setStartDate(startStr);
      setEndDate(endStr);
      setQualificationSlots(0);
      setPublicationStatus('draft');
      setStatus('upcoming');
    }
    setFormErrors({});
    setSubmissionError(null);
  }, [tournamentToEdit, isOpen, venues]);

  const handleDisciplineTypeChange = (type: 'sports' | 'esports') => {
    setDisciplineType(type);
    if (type === 'sports') {
      setSportType(APPROVED_TRADITIONAL_SPORTS[0]);
    } else {
      setSportType(APPROVED_ESPORTS[0]);
    }
  };

  const handleSubmit = async (overridePubStatus?: 'draft' | 'published') => {
    setSubmissionError(null);
    const targetPubStatus = overridePubStatus ?? publicationStatus;

    let finalVenueId = venueId;
    if (venueInput.trim()) {
      const matching = venues.find(
        (v) => v.name.trim().toLowerCase() === venueInput.trim().toLowerCase()
      );
      if (matching) {
        finalVenueId = matching.id;
      } else {
        try {
          const created = await getOrCreateVenue(venueInput.trim());
          finalVenueId = created.id;
        } catch {
          finalVenueId = venueId;
        }
      }
    } else {
      finalVenueId = null;
    }

    const payload: TournamentFormData = {
      title,
      sport_type: sportType,
      format,
      rules: rules || null,
      venue_id: finalVenueId,
      start_date: startDate,
      end_date: endDate || null,
      qualification_slots: Number(qualificationSlots) || 0,
      publication_status: targetPubStatus,
      status,
      completed_at: status === 'completed' ? tournamentToEdit?.completed_at || new Date().toISOString() : null,
    };

    const validation = validateTournamentData(payload);
    if (!validation.isValid) {
      setFormErrors(validation.errors);
      return;
    }

    setFormErrors({});
    setIsSubmitting(true);

    try {
      const result = await onSave(payload);
      if (!result.success) {
        setSubmissionError(result.error || 'Failed to save tournament.');
      } else {
        onClose();
      }
    } catch (err: unknown) {
      setSubmissionError(err instanceof Error ? err.message : 'An unexpected error occurred.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-[var(--primary-accent)]" />
          <span>{isEditing ? 'Edit Tournament' : 'Create Sports or Esports Tournament'}</span>
        </div>
      }
      maxWidth="lg"
    >
      <div className="space-y-4 text-xs">
        {submissionError && (
          <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-600 rounded-[4px] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{submissionError}</span>
          </div>
        )}

        {/* Title */}
        <div>
          <label className="block font-medium mb-1 text-[var(--text-primary)]">
            Tournament Title <span className="text-red-500">*</span>
          </label>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Inter-Barangay Basketball Cup 2026"
            error={Boolean(formErrors.title)}
          />
          {formErrors.title && <p className="mt-1 text-[11px] text-red-500">{formErrors.title}</p>}
        </div>

        {/* Category Classification Selector (Traditional Sports vs Esports) */}
        <div>
          <label className="block font-medium mb-1 text-[var(--text-primary)]">
            Competition Discipline Classification <span className="text-red-500">*</span>
          </label>
          <div className="grid grid-cols-2 gap-2 mb-2">
            <button
              type="button"
              onClick={() => handleDisciplineTypeChange('sports')}
              className={`p-2 rounded-[4px] border text-left cursor-pointer transition-colors flex items-center gap-2 ${disciplineType === 'sports'
                ? 'border-[var(--primary-accent)] bg-[var(--primary-accent)]/10 text-[var(--primary-accent)] font-semibold'
                : 'border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--canvas)]'
                }`}
            >
              <Trophy className="w-4 h-4" />
              <div>
                <div className="font-semibold text-xs">Traditional Sports</div>
                <div className="text-[10px] text-[var(--text-muted)]">Physical court, field, and regulation rules</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleDisciplineTypeChange('esports')}
              className={`p-2 rounded-[4px] border text-left cursor-pointer transition-colors flex items-center gap-2 ${disciplineType === 'esports'
                ? 'border-[var(--accent-esport)] bg-[var(--accent-esport)]/10 text-[var(--accent-esport)] font-semibold'
                : 'border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--canvas)]'
                }`}
            >
              <Gamepad2 className="w-4 h-4" />
              <div>
                <div className="font-semibold text-xs">Esports Disciplines</div>
                <div className="text-[10px] text-[var(--text-muted)]">Digital MOBA, FPS, Battle Royale hubs</div>
              </div>
            </button>
          </div>

          {/* Specific Sport/Game Select */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1 text-[var(--text-primary)]">
                Specific Sport / Game Discipline <span className="text-red-500">*</span>
              </label>
              <Select
                value={sportType}
                onChange={(e) => setSportType(e.target.value)}
                className="w-full"
                error={Boolean(formErrors.sport_type)}
              >
                {disciplineType === 'sports'
                  ? APPROVED_TRADITIONAL_SPORTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))
                  : APPROVED_ESPORTS.map((e) => (
                    <option key={e} value={e}>
                      {e}
                    </option>
                  ))}
              </Select>
              {formErrors.sport_type && <p className="mt-1 text-[11px] text-red-500">{formErrors.sport_type}</p>}
            </div>

            {/* Tournament Format */}
            <div>
              <label className="block font-medium mb-1 text-[var(--text-primary)]">
                Tournament Format <span className="text-red-500">*</span>
              </label>
              <Select
                value={format}
                onChange={(e) => setFormat(e.target.value as TournamentFormat)}
                className="w-full"
                error={Boolean(formErrors.format)}
              >
                {APPROVED_TOURNAMENT_FORMATS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </Select>
              {formErrors.format && <p className="mt-1 text-[11px] text-red-500">{formErrors.format}</p>}
            </div>
          </div>
        </div>

        {/* Venue & Qualification Slots */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium mb-1 text-[var(--text-primary)] flex items-center justify-between">
              <span className="flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                <span>Host Venue / Location</span>
              </span>
              {venueInput && (
                <button
                  type="button"
                  onClick={() => {
                    setVenueInput('');
                    setVenueId(null);
                  }}
                  className="text-[10px] text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </label>
            <input
              type="text"
              value={venueInput}
              onChange={(e) => {
                const val = e.target.value;
                setVenueInput(val);
                const matched = venues.find(
                  (v) => v.name.trim().toLowerCase() === val.trim().toLowerCase()
                );
                setVenueId(matched ? matched.id : null);
              }}
              placeholder="Type host venue or location (e.g. Municipal Gymnasium)..."
              className="w-full bg-[var(--canvas)] text-[var(--text-primary)] border border-[var(--border)] rounded-[4px] px-3 py-2 text-xs focus:outline-none focus:border-[var(--primary-accent)] placeholder:text-[var(--text-muted)] transition-colors"
            />
            <p className="mt-1 text-[10px] text-[var(--text-muted)]">
              Enter any host venue or playing field. Existing venues auto-link; new locations are saved automatically.
            </p>
          </div>

          <div>
            <label className="block font-medium mb-1 text-[var(--text-primary)] flex items-center gap-1">
              <Award className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              <span>Qualification Slots (Top-N Advancement)</span>
            </label>
            <Input
              type="number"
              min={0}
              value={qualificationSlots}
              onChange={(e) => setQualificationSlots(parseInt(e.target.value, 10) || 0)}
              placeholder="e.g. 4 for Top 4 advancing to Semifinals"
              error={Boolean(formErrors.qualification_slots)}
            />
            <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
              For Round Robin & League formats: highlights top teams advancing to playoffs.
            </p>
            {formErrors.qualification_slots && (
              <p className="mt-1 text-[11px] text-red-500">{formErrors.qualification_slots}</p>
            )}
          </div>
        </div>

        {/* Start Date & End Date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium mb-1 text-[var(--text-primary)] flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              <span>Start Date</span> <span className="text-red-500">*</span>
            </label>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              error={Boolean(formErrors.start_date)}
            />
            {formErrors.start_date && <p className="mt-1 text-[11px] text-red-500">{formErrors.start_date}</p>}
          </div>

          <div>
            <label className="block font-medium mb-1 text-[var(--text-primary)] flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              <span>End Date</span>
            </label>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              error={Boolean(formErrors.end_date)}
            />
            {formErrors.end_date && <p className="mt-1 text-[11px] text-red-500">{formErrors.end_date}</p>}
          </div>
        </div>

        {/* Rules & Guidelines */}
        <div>
          <label className="block font-medium mb-1 text-[var(--text-primary)] flex items-center gap-1">
            <FileText className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            <span>Official Tournament Rules & Regulation Notes</span>
          </label>
          <textarea
            value={rules}
            onChange={(e) => setRules(e.target.value)}
            rows={3}
            placeholder="Official match pacing, series format, tiebreaker rules, player eligibility, or match equipment guidelines..."
            className="w-full bg-[var(--canvas)] text-[var(--text-primary)] border border-[var(--border)] rounded-[4px] p-2 text-xs focus:outline-none focus:border-[var(--primary-accent)] placeholder:text-[var(--text-muted)] transition-colors resize-y"
          />
        </div>

        {/* Lifecycle Status & Publication State */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium mb-1 text-[var(--text-primary)]">
              Competition Lifecycle Status
            </label>
            <Select
              value={status}
              onChange={(e) => setStatus(e.target.value as any)}
              className="w-full"
            >
              <option value="upcoming">Upcoming</option>
              <option value="ongoing">Ongoing</option>
              <option value="completed">Completed (Permanent Preservation Trigger)</option>
              <option value="cancelled">Cancelled</option>
            </Select>
          </div>

          <div>
            <label className="block font-medium mb-1 text-[var(--text-primary)]">
              Publication Visibility
            </label>
            <Select
              value={publicationStatus}
              onChange={(e) => setPublicationStatus(e.target.value as any)}
              className="w-full"
            >
              <option value="draft">Draft (Admin Workspace Only)</option>
              <option value="published">Published (Live on Public Portal)</option>
            </Select>
          </div>
        </div>

        {/* Modal Action Buttons */}
        <div className="sticky bottom-0 bg-white dark:bg-zinc-900 -mx-5 -mb-4 px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 shrink-0 z-10">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>

          <div className="flex items-center gap-2">
            {!isEditing && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleSubmit('draft')}
                disabled={isSubmitting}
              >
                Save as Draft
              </Button>
            )}

            <Button
              variant="primary"
              size="sm"
              onClick={() => handleSubmit(isEditing ? publicationStatus : 'published')}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Saving...' : isEditing ? 'Save Tournament Changes' : 'Publish Tournament'}
            </Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
};
