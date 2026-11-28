import React, { useState, useEffect } from 'react';
import { Dialog } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import {
  APPROVED_EVENT_CATEGORIES,
  validateEventData,
  type EventFormData,
  type EventRow,
} from '../../lib/events-service';
import { getOrCreateVenue } from '../../lib/scheduling-service';
import { AlertCircle, Calendar, Clock, MapPin, Tag, FileText } from 'lucide-react';

export interface EventFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: EventFormData) => Promise<{ success: boolean; error?: string }>;
  eventToEdit?: EventRow | null;
}

function toDatetimeLocal(isoString?: string | null): string {
  if (!isoString) return '';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '';
    const pad = (n: number) => n.toString().padStart(2, '0');
    const year = d.getFullYear();
    const month = pad(d.getMonth() + 1);
    const day = pad(d.getDate());
    const hours = pad(d.getHours());
    const minutes = pad(d.getMinutes());
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  } catch {
    return '';
  }
}

function fromDatetimeLocal(localString: string): string {
  if (!localString) return '';
  try {
    const d = new Date(localString);
    if (isNaN(d.getTime())) return '';
    return d.toISOString();
  } catch {
    return '';
  }
}

export const EventFormModal: React.FC<EventFormModalProps> = ({
  isOpen,
  onClose,
  onSave,
  eventToEdit,
}) => {
  const isEditing = Boolean(eventToEdit);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>(APPROVED_EVENT_CATEGORIES[0]);
  const [venueId, setVenueId] = useState<string | null>(null);
  const [venueName, setVenueName] = useState('');
  const [startDateTime, setStartDateTime] = useState('');
  const [endDateTime, setEndDateTime] = useState('');
  const [publicationStatus, setPublicationStatus] = useState<'draft' | 'published'>('draft');
  const [status, setStatus] = useState<'upcoming' | 'ongoing' | 'completed' | 'cancelled'>('upcoming');
  const [posterUrl, setPosterUrl] = useState('');

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState<string | null>(null);

  useEffect(() => {
    if (eventToEdit) {
      setTitle(eventToEdit.title);
      setDescription(eventToEdit.description || '');
      setCategory(eventToEdit.category || APPROVED_EVENT_CATEGORIES[0]);
      setVenueId(eventToEdit.venue_id || null);
      setVenueName(eventToEdit.venue_name || '');
      setStartDateTime(toDatetimeLocal(eventToEdit.start_time));
      setEndDateTime(toDatetimeLocal(eventToEdit.end_time));
      setPublicationStatus(eventToEdit.publication_status);
      setStatus(eventToEdit.status);
      setPosterUrl(eventToEdit.poster_url || '');
    } else {
      // Default new event values
      const now = new Date();
      now.setHours(9, 0, 0, 0);
      now.setDate(now.getDate() + 1); // Tomorrow 9:00 AM
      const later = new Date(now);
      later.setHours(17, 0, 0, 0); // Tomorrow 5:00 PM

      setTitle('');
      setDescription('');
      setCategory(APPROVED_EVENT_CATEGORIES[0]);
      setVenueId(null);
      setVenueName('');
      setStartDateTime(toDatetimeLocal(now.toISOString()));
      setEndDateTime(toDatetimeLocal(later.toISOString()));
      setPublicationStatus('draft');
      setStatus('upcoming');
      setPosterUrl('');
    }
    setFormErrors({});
    setSubmissionError(null);
  }, [eventToEdit, isOpen]);

  const handleSubmit = async (overridePubStatus?: 'draft' | 'published') => {
    setSubmissionError(null);

    const targetPubStatus = overridePubStatus ?? publicationStatus;

    let finalVenueId = venueId;
    if (venueName.trim()) {
      try {
        const v = await getOrCreateVenue(venueName.trim());
        finalVenueId = v.id || venueId;
      } catch {
        finalVenueId = venueId;
      }
    }

    const payload: EventFormData = {
      title,
      description,
      category,
      venue_id: finalVenueId,
      venue_name: venueName.trim(),
      start_time: fromDatetimeLocal(startDateTime),
      end_time: fromDatetimeLocal(endDateTime),
      publication_status: targetPubStatus,
      status,
      poster_url: posterUrl || null,
      poster_storage_path: eventToEdit?.poster_storage_path || null,
      completed_at: status === 'completed' ? eventToEdit?.completed_at || new Date().toISOString() : null,
    };

    const validation = validateEventData(payload);
    if (!validation.isValid) {
      setFormErrors(validation.errors);
      return;
    }

    setFormErrors({});
    setIsSubmitting(true);

    try {
      const result = await onSave(payload);
      if (!result.success) {
        setSubmissionError(result.error || 'Failed to save event.');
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
          <Calendar className="w-5 h-5 text-[var(--primary-accent)]" />
          <span>{isEditing ? 'Edit Community Event' : 'Create Community Event'}</span>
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
            Event Title <span className="text-red-500">*</span>
          </label>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Magsaysay Agro-Industrial Fair 2026"
            error={Boolean(formErrors.title)}
          />
          {formErrors.title && (
            <p className="mt-1 text-[11px] text-red-500">{formErrors.title}</p>
          )}
        </div>

        {/* Category & Status Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium mb-1 text-[var(--text-primary)] flex items-center gap-1">
              <Tag className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              <span>Category</span> <span className="text-red-500">*</span>
            </label>
            <Select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full"
              error={Boolean(formErrors.category)}
            >
              {APPROVED_EVENT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </Select>
            {formErrors.category && (
              <p className="mt-1 text-[11px] text-red-500">{formErrors.category}</p>
            )}
          </div>

          <div>
            <label className="block font-medium mb-1 text-[var(--text-primary)]">
              Activity Lifecycle Status
            </label>
            <Select
              value={status}
              onChange={(e) => setStatus(e.target.value as any)}
              className="w-full"
            >
              <option value="upcoming">Upcoming</option>
              <option value="ongoing">Ongoing</option>
              <option value="completed">Completed (Retention Trigger)</option>
              <option value="cancelled">Cancelled</option>
            </Select>
          </div>
        </div>

        {/* Venue / Location (Manual Free-Text Input, No Predefined Dropdowns) */}
        <div>
          <label className="block font-medium mb-1 text-[var(--text-primary)] flex items-center justify-between">
            <span className="flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              <span>Venue / Location</span> <span className="text-red-500">*</span>
            </span>
            {venueName && (
              <button
                type="button"
                onClick={() => {
                  setVenueName('');
                  setVenueId(null);
                }}
                className="text-[10px] text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
              >
                Clear
              </button>
            )}
          </label>
          <Input
            value={venueName}
            onChange={(e) => setVenueName(e.target.value)}
            placeholder="Type physical venue or site name (e.g. Magsaysay Municipal Plaza)..."
            error={Boolean(formErrors.venue_name)}
          />
          {formErrors.venue_name && (
            <p className="mt-1 text-[11px] text-red-500">{formErrors.venue_name}</p>
          )}
        </div>

        {/* Date and Time Range */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium mb-1 text-[var(--text-primary)] flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              <span>Start Date & Time</span> <span className="text-red-500">*</span>
            </label>
            <Input
              type="datetime-local"
              value={startDateTime}
              onChange={(e) => setStartDateTime(e.target.value)}
              error={Boolean(formErrors.start_time)}
            />
            {formErrors.start_time && (
              <p className="mt-1 text-[11px] text-red-500">{formErrors.start_time}</p>
            )}
          </div>

          <div>
            <label className="block font-medium mb-1 text-[var(--text-primary)] flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              <span>End Date & Time</span> <span className="text-red-500">*</span>
            </label>
            <Input
              type="datetime-local"
              value={endDateTime}
              onChange={(e) => setEndDateTime(e.target.value)}
              error={Boolean(formErrors.end_time)}
            />
            {formErrors.end_time && (
              <p className="mt-1 text-[11px] text-red-500">{formErrors.end_time}</p>
            )}
          </div>
        </div>

        {/* Description */}
        <div>
          <label className="block font-medium mb-1 text-[var(--text-primary)] flex items-center gap-1">
            <FileText className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            <span>Description / Program Outline</span>
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder="Provide context, event agenda, guidelines, or details for attendees..."
            className="w-full bg-[var(--canvas)] text-[var(--text-primary)] border border-[var(--border)] rounded-[4px] p-2 text-xs focus:outline-none focus:border-[var(--primary-accent)] placeholder:text-[var(--text-muted)] transition-colors resize-y"
          />
        </div>

        {/* Poster / Asset URL */}
        <div>
          <label className="block font-medium mb-1 text-[var(--text-primary)]">
            Promotional Poster URL (Optional)
          </label>
          <Input
            value={posterUrl}
            onChange={(e) => setPosterUrl(e.target.value)}
            placeholder="https://... or /assets/poster.jpg"
          />
        </div>

        {/* Publication Status Selector */}
        <div className="p-3 bg-[var(--surface)] border border-[var(--border)] rounded-[4px] space-y-2">
          <div className="font-medium text-[var(--text-primary)]">Publication State</div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPublicationStatus('draft')}
              className={`p-2.5 rounded-[4px] border text-left cursor-pointer transition-colors ${
                publicationStatus === 'draft'
                  ? 'border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-300 font-semibold shadow-xs'
                  : 'border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--canvas)]'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                <span>Save as Draft</span>
              </div>
              <div className="text-[10px] mt-0.5 text-[var(--text-muted)]">
                Visible only to logged-in municipal administrators. Hidden from the public.
              </div>
            </button>

            <button
              type="button"
              onClick={() => setPublicationStatus('published')}
              className={`p-2.5 rounded-[4px] border text-left cursor-pointer transition-colors ${
                publicationStatus === 'published'
                  ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold shadow-xs'
                  : 'border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--canvas)]'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span>Publish Immediately</span>
              </div>
              <div className="text-[10px] mt-0.5 text-[var(--text-muted)]">
                Exposed directly on the official public calendar and public event portal.
              </div>
            </button>
          </div>
        </div>

        {/* Modal Action Buttons */}
        <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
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
              {isSubmitting
                ? 'Saving...'
                : isEditing
                ? 'Save Event Changes'
                : 'Publish Event'}
            </Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
};
