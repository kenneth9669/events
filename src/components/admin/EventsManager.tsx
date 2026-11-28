import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { EmptyState } from '../ui/EmptyState';
import { LoadingState } from '../ui/LoadingState';
import {
  fetchAdminEvents,
  createCommunityEvent,
  updateCommunityEvent,
  deleteCommunityEvent,
  toggleEventPublication,
  APPROVED_EVENT_CATEGORIES,
  type EventRow,
  type EventFormData,
} from '../../lib/events-service';
import { calculateRetentionStatus, DAY_20_REMINDER_MESSAGE } from '../../lib/retention';
import { EventFormModal } from './EventFormModal';
import {
  EventActionConfirmModal,
  type ActionConfirmType,
} from './EventActionConfirmModal';
import {
  Plus,
  Search,
  Globe,
  EyeOff,
  Edit2,
  Trash2,
  Clock,
  Calendar,
  MapPin,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  FileText,
} from 'lucide-react';

export const EventsManager: React.FC = () => {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPublication, setSelectedPublication] = useState<'all' | 'published' | 'draft'>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  // Modals state
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [eventToEdit, setEventToEdit] = useState<EventRow | null>(null);

  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [confirmActionType, setConfirmActionType] = useState<ActionConfirmType>('delete');
  const [confirmTargetEvent, setConfirmTargetEvent] = useState<EventRow | null>(null);
  const [isProcessingAction, setIsProcessingAction] = useState(false);

  const loadEvents = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const { data, error } = await fetchAdminEvents();
      if (error && (!data || data.length === 0)) {
        setErrorMessage(error);
      } else {
        setEvents(data);
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load community events.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEvents();

    const handleEventsUpdated = () => {
      loadEvents();
    };

    window.addEventListener('magsaysay:events-updated', handleEventsUpdated);
    return () => window.removeEventListener('magsaysay:events-updated', handleEventsUpdated);
  }, [loadEvents]);

  // Toast banner auto-dismiss
  useEffect(() => {
    if (successBanner) {
      const timer = setTimeout(() => setSuccessBanner(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [successBanner]);

  // Derived filtered events
  const filteredEvents = useMemo(() => {
    return events.filter((e) => {
      if (selectedPublication !== 'all' && e.publication_status !== selectedPublication) {
        return false;
      }
      if (selectedStatus !== 'all' && e.status !== selectedStatus) {
        return false;
      }
      if (selectedCategory !== 'all' && e.category !== selectedCategory) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = e.title.toLowerCase().includes(q);
        const matchesVenue = e.venue_name.toLowerCase().includes(q);
        const matchesDesc = e.description ? e.description.toLowerCase().includes(q) : false;
        if (!matchesTitle && !matchesVenue && !matchesDesc) {
          return false;
        }
      }
      return true;
    });
  }, [events, selectedPublication, selectedStatus, selectedCategory, searchQuery]);

  // Metrics calculation
  const metrics = useMemo(() => {
    const total = events.length;
    const published = events.filter((e) => e.publication_status === 'published').length;
    const drafts = events.filter((e) => e.publication_status === 'draft').length;
    const activeUpcoming = events.filter((e) => e.status === 'upcoming' || e.status === 'ongoing').length;
    const completed = events.filter((e) => e.status === 'completed').length;
    return { total, published, drafts, activeUpcoming, completed };
  }, [events]);

  // Check for retention notices among completed events
  const retentionAlerts = useMemo(() => {
    const completedEvents = events.filter((e) => e.status === 'completed' && e.completed_at);
    return completedEvents
      .map((e) => ({
        event: e,
        retention: calculateRetentionStatus(e.completed_at!),
      }))
      .filter((item) => item.retention.isDay20WarningActive || item.retention.isExpiredDay25);
  }, [events]);

  // Event creation or edit save
  const handleSaveEvent = async (formData: EventFormData): Promise<{ success: boolean; error?: string }> => {
    try {
      if (eventToEdit) {
        const { error } = await updateCommunityEvent(eventToEdit.id, formData);
        if (error) return { success: false, error };
        setSuccessBanner(`Event "${formData.title}" updated successfully.`);
      } else {
        const { error } = await createCommunityEvent(formData);
        if (error) return { success: false, error };
        setSuccessBanner(
          formData.publication_status === 'published'
            ? `Event "${formData.title}" created and published to the public portal.`
            : `Event "${formData.title}" saved as draft.`
        );
      }
      await loadEvents();
      return { success: true };
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to save event.',
      };
    }
  };

  // Open confirm modal for publish/unpublish/delete
  const triggerActionConfirm = (event: EventRow, type: ActionConfirmType) => {
    setConfirmTargetEvent(event);
    setConfirmActionType(type);
    setConfirmModalOpen(true);
  };

  // Execute confirmed action
  const handleExecuteConfirmedAction = async () => {
    if (!confirmTargetEvent) return;
    setIsProcessingAction(true);
    try {
      if (confirmActionType === 'delete') {
        const { success, error } = await deleteCommunityEvent(confirmTargetEvent.id);
        if (!success) {
          setErrorMessage(error || 'Failed to delete event.');
        } else {
          setSuccessBanner(`Event "${confirmTargetEvent.title}" was deleted.`);
          await loadEvents();
        }
      } else if (confirmActionType === 'publish') {
        const { error } = await toggleEventPublication(confirmTargetEvent.id, 'published');
        if (error) {
          setErrorMessage(error);
        } else {
          setSuccessBanner(`Event "${confirmTargetEvent.title}" is now published.`);
          await loadEvents();
        }
      } else if (confirmActionType === 'unpublish') {
        const { error } = await toggleEventPublication(confirmTargetEvent.id, 'draft');
        if (error) {
          setErrorMessage(error);
        } else {
          setSuccessBanner(`Event "${confirmTargetEvent.title}" reverted to draft.`);
          await loadEvents();
        }
      }
    } finally {
      setIsProcessingAction(false);
      setConfirmModalOpen(false);
      setConfirmTargetEvent(null);
    }
  };

  const formatSchedule = (startIso: string, endIso: string) => {
    try {
      const s = new Date(startIso);
      const e = new Date(endIso);
      if (isNaN(s.getTime()) || isNaN(e.getTime())) return { date: startIso, time: endIso };

      const dateStr = s.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      const startTime = s.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
      const endTime = e.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

      // If same date
      if (s.toDateString() === e.toDateString()) {
        return { date: dateStr, time: `${startTime} – ${endTime}` };
      }
      const endDateStr = e.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      return { date: `${dateStr} – ${endDateStr}`, time: `${startTime} – ${endTime}` };
    } catch {
      return { date: startIso, time: endIso };
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div>
          <div className="micro-label text-[var(--text-muted)] mb-1">EVENT OPERATIONS</div>
          <h1 className="text-xl sm:text-2xl font-heading font-bold text-[var(--text-primary)] tracking-tight">
            Community Events Management
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Author, schedule, publish, and oversee community programs and public events.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="primary"
            size="md"
            onClick={() => {
              setEventToEdit(null);
              setIsFormModalOpen(true);
            }}
            className="shadow-xs shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Create Community Event</span>
          </Button>
        </div>
      </div>

      {/* Success Notification Banner */}
      {successBanner && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 rounded-[4px] flex items-center justify-between text-xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
            <span>{successBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessBanner(null)}
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Error Notification Banner */}
      {errorMessage && (
        <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 rounded-[4px] flex items-center justify-between text-xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <XCircle className="w-4 h-4 shrink-0 text-red-500" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Day 20 Retention Warning Notice Banner */}
      {retentionAlerts.length > 0 && (
        <div className="p-4 bg-amber-500/10 border border-amber-500/40 rounded-[4px] space-y-2">
          <div className="flex items-center gap-2 text-amber-800 dark:text-amber-200 font-semibold text-xs">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>25-Day Municipal Data Retention Notice</span>
          </div>
          <div className="p-2.5 bg-[var(--surface-elevated)] border border-amber-500/30 rounded-[4px] text-xs font-mono text-[var(--text-primary)]">
            "{DAY_20_REMINDER_MESSAGE}"
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">
            {retentionAlerts.length} completed event(s) have reached or exceeded the Day 20 notification window.
          </div>
        </div>
      )}

      {/* Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card className="p-3.5 space-y-1">
          <div className="micro-label text-[var(--text-muted)]">TOTAL EVENTS</div>
          <div className="text-2xl font-mono font-bold text-[var(--text-primary)]">
            {metrics.total}
          </div>
          <div className="text-[10px] text-[var(--text-muted)]">All municipal records</div>
        </Card>

        <Card className="p-3.5 space-y-1">
          <div className="micro-label text-emerald-600 dark:text-emerald-400">PUBLISHED</div>
          <div className="text-2xl font-mono font-bold text-emerald-600 dark:text-emerald-400">
            {metrics.published}
          </div>
          <div className="text-[10px] text-[var(--text-muted)]">Live on public calendar</div>
        </Card>

        <Card className="p-3.5 space-y-1">
          <div className="micro-label text-amber-600 dark:text-amber-400">DRAFTS</div>
          <div className="text-2xl font-mono font-bold text-amber-600 dark:text-amber-400">
            {metrics.drafts}
          </div>
          <div className="text-[10px] text-[var(--text-muted)]">Hidden from citizen portal</div>
        </Card>

        <Card className="p-3.5 space-y-1">
          <div className="micro-label text-[var(--primary-accent)]">UPCOMING / ACTIVE</div>
          <div className="text-2xl font-mono font-bold text-[var(--primary-accent)]">
            {metrics.activeUpcoming}
          </div>
          <div className="text-[10px] text-[var(--text-muted)]">{metrics.completed} completed</div>
        </Card>
      </div>

      {/* Filter and Search Bar */}
      <Card className="p-3.5 space-y-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              type="text"
              placeholder="Search by event title, venue, or description..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          {/* Publication Filter Pills */}
          <div className="flex items-center gap-1 p-1 bg-[var(--canvas)] border border-[var(--border)] rounded-[4px] shrink-0 text-xs">
            <button
              type="button"
              onClick={() => setSelectedPublication('all')}
              className={`px-2.5 py-1 rounded-[3px] font-medium transition-colors cursor-pointer ${
                selectedPublication === 'all'
                  ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] shadow-xs font-semibold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setSelectedPublication('published')}
              className={`px-2.5 py-1 rounded-[3px] font-medium transition-colors cursor-pointer flex items-center gap-1 ${
                selectedPublication === 'published'
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Globe className="w-3 h-3" />
              <span>Published</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedPublication('draft')}
              className={`px-2.5 py-1 rounded-[3px] font-medium transition-colors cursor-pointer flex items-center gap-1 ${
                selectedPublication === 'draft'
                  ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 font-semibold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <EyeOff className="w-3 h-3" />
              <span>Drafts</span>
            </button>
          </div>

          {/* Status Dropdown */}
          <div className="w-full md:w-44">
            <Select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full"
            >
              <option value="all">All Statuses</option>
              <option value="upcoming">Upcoming</option>
              <option value="ongoing">Ongoing</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </Select>
          </div>

          {/* Category Dropdown */}
          <div className="w-full md:w-48">
            <Select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full"
            >
              <option value="all">All Categories</option>
              {APPROVED_EVENT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </Card>

      {/* Events Table / List View */}
      {isLoading ? (
        <LoadingState message="Loading municipal community events..." />
      ) : filteredEvents.length === 0 ? (
        <EmptyState
          title="No Community Events Found"
          description={
            searchQuery || selectedPublication !== 'all' || selectedStatus !== 'all'
              ? 'No events match your current filter parameters. Try clearing your search or status filters.'
              : 'No community events are registered in the system yet. Click "Create Community Event" to author your first event.'
          }
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchQuery('');
                setSelectedPublication('all');
                setSelectedStatus('all');
                setSelectedCategory('all');
              }}
            >
              Clear All Filters
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)] px-1">
            <span>
              Showing <span className="font-semibold text-[var(--text-primary)]">{filteredEvents.length}</span> of {events.length} events
            </span>
            <span className="text-[11px]">Sorted by start time (newest first)</span>
          </div>

          <div className="border border-[var(--border)] rounded-[4px] overflow-hidden bg-[var(--surface)]">
            <div className="overflow-x-auto w-full">
              <table className="w-full text-left text-xs min-w-[680px]">
                <thead className="bg-[var(--canvas)] border-b border-[var(--border)] text-[var(--text-muted)] font-medium">
                  <tr>
                    <th className="py-2 px-2.5">Event Details</th>
                    <th className="py-2 px-2">Venue / Location</th>
                    <th className="py-2 px-2">Schedule</th>
                    <th className="py-2 px-2">Publication State</th>
                    <th className="py-2 px-2">Lifecycle Status</th>
                    <th className="py-2 px-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {filteredEvents.map((evt) => {
                    const isPublished = evt.publication_status === 'published';
                    const retention =
                      evt.status === 'completed' && evt.completed_at
                        ? calculateRetentionStatus(evt.completed_at)
                        : null;
                    const sched = formatSchedule(evt.start_time, evt.end_time);

                    return (
                      <tr
                        key={evt.id}
                        className="hover:bg-[var(--canvas)]/60 transition-colors"
                      >
                        {/* Event Details */}
                        <td className="py-2 px-2.5 max-w-[200px]">
                          <div className="space-y-0.5">
                            <div className="font-semibold text-[var(--text-primary)] text-sm leading-tight truncate" title={evt.title}>
                              {evt.title}
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="inline-flex items-center px-1.5 py-0.2 rounded-[3px] text-[10px] font-medium border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text-muted)]">
                                {evt.category}
                              </span>
                              {evt.poster_url && (
                                <span className="text-[10px] text-[var(--text-muted)] flex items-center gap-0.5">
                                  <FileText className="w-3 h-3" />
                                  <span>Poster</span>
                                </span>
                              )}
                            </div>
                            {evt.description && (
                              <p className="text-[11px] text-[var(--text-muted)] line-clamp-1 mt-0.5">
                                {evt.description}
                              </p>
                            )}
                          </div>
                        </td>

                        {/* Venue */}
                        <td className="py-2 px-2 max-w-[130px]">
                          <div className="flex items-center gap-1.5 text-[var(--text-primary)]">
                            <MapPin className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                            <span className="font-medium truncate text-xs" title={evt.venue_name}>{evt.venue_name}</span>
                          </div>
                        </td>

                        {/* Schedule */}
                        <td className="py-2 px-2 max-w-[160px]">
                          <div className="font-mono text-[11px] leading-tight space-y-0.5">
                            <div className="flex items-center gap-1 text-[var(--text-primary)] font-medium">
                              <Calendar className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
                              <span className="truncate">{sched.date}</span>
                            </div>
                            <div className="flex items-center gap-1 text-[var(--text-muted)] text-[10px]">
                              <Clock className="w-3 h-3 shrink-0" />
                              <span className="truncate">{sched.time}</span>
                            </div>
                          </div>
                        </td>

                        {/* Publication Status */}
                        <td className="py-2 px-2 whitespace-nowrap">
                          {isPublished ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                              <Globe className="w-3 h-3" />
                              <span>PUBLISHED</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] text-[10px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                              <EyeOff className="w-3 h-3" />
                              <span>DRAFT</span>
                            </span>
                          )}
                        </td>

                        {/* Lifecycle Status */}
                        <td className="py-2 px-2 whitespace-nowrap">
                          <div className="space-y-0.5">
                            <div>
                              {evt.status === 'upcoming' && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded-[3px] text-[10px] font-mono font-medium bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/30">
                                  UPCOMING
                                </span>
                              )}
                              {evt.status === 'ongoing' && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded-[3px] text-[10px] font-mono font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                                  ONGOING
                                </span>
                              )}
                              {evt.status === 'completed' && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded-[3px] text-[10px] font-mono font-medium bg-slate-500/10 text-slate-700 dark:text-slate-300 border border-slate-500/30">
                                  COMPLETED
                                </span>
                              )}
                              {evt.status === 'cancelled' && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded-[3px] text-[10px] font-mono font-medium bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/30">
                                  CANCELLED
                                </span>
                              )}
                            </div>

                            {/* Retention Subtitle for completed events */}
                            {retention && (
                              <div
                                className={`text-[10px] font-mono ${
                                  retention.isExpiredDay25
                                    ? 'text-red-500 font-bold'
                                    : retention.isDay20WarningActive
                                    ? 'text-amber-600 font-bold'
                                    : 'text-[var(--text-muted)]'
                                }`}
                              >
                                {retention.isExpiredDay25
                                  ? 'Day 25+ Overdue Cleanup'
                                  : retention.isDay20WarningActive
                                  ? `Day ${retention.daysSinceCompletion} (Warning Active)`
                                  : `Day ${retention.daysSinceCompletion} (${retention.daysRemainingBeforePurge}d left)`}
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Actions */}
                        <td className="py-2 px-2.5 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            {/* Toggle Publish Button */}
                            {isPublished ? (
                              <button
                                type="button"
                                title="Revert to Draft"
                                onClick={() => triggerActionConfirm(evt, 'unpublish')}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs text-amber-600 dark:text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 transition-colors cursor-pointer"
                              >
                                <EyeOff className="w-3.5 h-3.5" />
                                <span>Unpublish</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                title="Publish Event"
                                onClick={() => triggerActionConfirm(evt, 'publish')}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 transition-colors cursor-pointer"
                              >
                                <Globe className="w-3.5 h-3.5" />
                                <span>Publish</span>
                              </button>
                            )}

                            {/* Edit Button */}
                            <button
                              type="button"
                              title="Edit Event"
                              onClick={() => {
                                setEventToEdit(evt);
                                setIsFormModalOpen(true);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs text-[var(--text-primary)] bg-[var(--surface-elevated)] hover:bg-[var(--surface)] border border-[var(--border)] transition-colors cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>

                            {/* Delete Button */}
                            <button
                              type="button"
                              title="Delete Event"
                              onClick={() => triggerActionConfirm(evt, 'delete')}
                              className="p-1 rounded text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 border border-transparent hover:border-red-500/20 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Event Create / Edit Form Modal */}
      <EventFormModal
        isOpen={isFormModalOpen}
        onClose={() => {
          setIsFormModalOpen(false);
          setEventToEdit(null);
        }}
        onSave={handleSaveEvent}
        eventToEdit={eventToEdit}
      />

      {/* Action Confirmation Modal (Delete / Publish / Unpublish) */}
      <EventActionConfirmModal
        isOpen={confirmModalOpen}
        onClose={() => {
          setConfirmModalOpen(false);
          setConfirmTargetEvent(null);
        }}
        onConfirm={handleExecuteConfirmedAction}
        event={confirmTargetEvent}
        actionType={confirmActionType}
        isProcessing={isProcessingAction}
      />
    </div>
  );
};
