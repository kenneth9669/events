import React from 'react';
import { Dialog } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { AlertTriangle, Globe, EyeOff, Trash2 } from 'lucide-react';
import type { EventRow } from '../../lib/events-service';

export type ActionConfirmType = 'delete' | 'publish' | 'unpublish';

export interface EventActionConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  event: EventRow | null;
  actionType: ActionConfirmType;
  isProcessing?: boolean;
}

export const EventActionConfirmModal: React.FC<EventActionConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  event,
  actionType,
  isProcessing = false,
}) => {
  if (!event) return null;

  const config = {
    delete: {
      title: 'Delete Community Event',
      icon: <Trash2 className="w-5 h-5 text-red-500" />,
      badgeColor: 'bg-red-500/10 text-red-600 border-red-500/30',
      description: `Are you sure you want to permanently delete "${event.title}"?`,
      details:
        'This action removes the event entry from both the municipal admin workspace and public schedules. This action cannot be undone.',
      confirmButtonText: 'Delete Event',
      confirmButtonVariant: 'danger' as const,
    },
    publish: {
      title: 'Publish Community Event',
      icon: <Globe className="w-5 h-5 text-emerald-500" />,
      badgeColor: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30',
      description: `Publish "${event.title}" to the Public Portal?`,
      details:
        'This event will become immediately visible to all citizens and visitors on the Public Events Calendar and informational portal.',
      confirmButtonText: 'Publish Now',
      confirmButtonVariant: 'primary' as const,
    },
    unpublish: {
      title: 'Unpublish Community Event',
      icon: <EyeOff className="w-5 h-5 text-amber-500" />,
      badgeColor: 'bg-amber-500/10 text-amber-600 border-amber-500/30',
      description: `Revert "${event.title}" to Draft Status?`,
      details:
        'This event will immediately be removed from the Public Calendar and hidden from citizen view. Only municipal administrators will be able to view and manage it.',
      confirmButtonText: 'Revert to Draft',
      confirmButtonVariant: 'secondary' as const,
    },
  }[actionType];

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2">
          {config.icon}
          <span>{config.title}</span>
        </div>
      }
      maxWidth="sm"
    >
      <div className="space-y-4 text-xs">
        <div className="flex items-start gap-3 p-3 bg-[var(--surface)] border border-[var(--border)] rounded-[4px]">
          <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold text-[var(--text-primary)]">{config.description}</p>
            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">{config.details}</p>
          </div>
        </div>

        <div className="p-2.5 rounded-[4px] bg-[var(--canvas)] border border-[var(--border)] space-y-1">
          <div className="text-[10px] text-[var(--text-muted)] font-mono uppercase">TARGET RECORD</div>
          <div className="font-medium text-[var(--text-primary)] text-xs truncate">{event.title}</div>
          <div className="text-[11px] text-[var(--text-muted)]">
            Category: <span className="text-[var(--text-primary)]">{event.category}</span> • Venue:{' '}
            <span className="text-[var(--text-primary)]">{event.venue_name}</span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border)]">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={isProcessing}>
            Cancel
          </Button>
          <Button
            variant={config.confirmButtonVariant}
            size="sm"
            onClick={onConfirm}
            disabled={isProcessing}
          >
            {isProcessing ? 'Processing...' : config.confirmButtonText}
          </Button>
        </div>
      </div>
    </Dialog>
  );
};
