import React, { useState } from 'react';
import { Sparkles, Trophy, Gamepad2, Swords } from 'lucide-react';
import type { UnifiedCalendarEntry } from '../../lib/public-portal-service';

export interface CalendarItemLogoProps {
  item: UnifiedCalendarEntry;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  showCategoryBadge?: boolean;
}

/**
 * Extracts 1-2 uppercase letters for initial emblem fallback.
 */
function getInitials(title: string, sportType?: string, filterType?: string): string {
  if (filterType === 'match') return 'VS';

  if (sportType) {
    const s = sportType.toLowerCase();
    if (s.includes('mobile legends') || s.includes('mlbb')) return 'ML';
    if (s.includes('valorant')) return 'VL';
    if (s.includes('basketball')) return 'BB';
    if (s.includes('volleyball')) return 'VB';
    if (s.includes('badminton')) return 'BM';
    if (s.includes('football') || s.includes('soccer')) return 'FB';
    if (s.includes('chess')) return 'CH';
    if (s.includes('table tennis')) return 'TT';
  }

  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  if (words.length === 1 && words[0].length >= 2) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return 'EV';
}

export const CalendarItemLogo: React.FC<CalendarItemLogoProps> = ({
  item,
  size = 'sm',
  className = '',
  showCategoryBadge = false,
}) => {
  const [imgError, setImgError] = useState(false);
  const imageUrl = item.logoUrl || item.posterUrl;

  const isEsports = item.filterType === 'esports_tournament' || item.category === 'esports';
  const isSports = item.filterType === 'sports_tournament' || item.category === 'sports';
  const isMatch = item.filterType === 'match';

  // Dimension classes
  const sizeConfig = {
    xs: {
      container: 'w-5 h-5 min-w-[20px] rounded',
      text: 'text-[9px] font-bold',
      icon: 'w-2.5 h-2.5',
      badge: 'w-1.5 h-1.5 -top-0.5 -right-0.5',
    },
    sm: {
      container: 'w-7 h-7 min-w-[28px] rounded-md',
      text: 'text-[10px] font-bold',
      icon: 'w-3 h-3',
      badge: 'w-2 h-2 -top-0.5 -right-0.5',
    },
    md: {
      container: 'w-10 h-10 min-w-[40px] rounded-lg',
      text: 'text-xs font-bold',
      icon: 'w-4 h-4',
      badge: 'w-2.5 h-2.5 -top-1 -right-1',
    },
    lg: {
      container: 'w-12 h-12 min-w-[48px] rounded-xl',
      text: 'text-sm font-bold',
      icon: 'w-5 h-5',
      badge: 'w-3 h-3 -top-1 -right-1',
    },
  }[size];

  // Visual Theme
  const theme = isEsports
    ? {
        bg: 'bg-purple-50 dark:bg-purple-950/70',
        text: 'text-purple-700 dark:text-purple-300',
        border: 'border-purple-200 dark:border-purple-800',
        ring: 'hover:ring-2 hover:ring-purple-400/40',
        dot: 'bg-purple-600',
        label: 'Esports',
        Icon: Gamepad2,
      }
    : isSports
    ? {
        bg: 'bg-emerald-50 dark:bg-emerald-950/70',
        text: 'text-emerald-700 dark:text-emerald-300',
        border: 'border-emerald-200 dark:border-emerald-800',
        ring: 'hover:ring-2 hover:ring-emerald-400/40',
        dot: 'bg-emerald-600',
        label: 'Sports',
        Icon: Trophy,
      }
    : isMatch
    ? {
        bg: 'bg-sky-50 dark:bg-sky-950/70',
        text: 'text-sky-700 dark:text-sky-300',
        border: 'border-sky-200 dark:border-sky-800',
        ring: 'hover:ring-2 hover:ring-sky-400/40',
        dot: 'bg-sky-500',
        label: 'Match',
        Icon: Swords,
      }
    : {
        bg: 'bg-blue-50 dark:bg-blue-950/70',
        text: 'text-blue-700 dark:text-blue-300',
        border: 'border-blue-200 dark:border-blue-800',
        ring: 'hover:ring-2 hover:ring-blue-400/40',
        dot: 'bg-blue-600',
        label: 'Event',
        Icon: Sparkles,
      };

  const initials = getInitials(item.title, item.sportType, item.filterType);
  const accessibleLabel = `${theme.label}: ${item.title} (${item.status})`;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 border select-none transition-all shadow-2xs ${sizeConfig.container} ${theme.bg} ${theme.text} ${theme.border} ${theme.ring} ${className}`}
      title={`${item.title} — ${item.categoryLabel} (${item.status})`}
      aria-label={accessibleLabel}
      role="img"
    >
      {imageUrl && !imgError ? (
        <img
          src={imageUrl}
          alt={item.title}
          onError={() => setImgError(true)}
          className="w-full h-full object-cover rounded-[inherit]"
          loading="lazy"
        />
      ) : (
        <div className="flex flex-col items-center justify-center leading-none">
          {size === 'xs' ? (
            <span className={sizeConfig.text}>{initials}</span>
          ) : size === 'sm' ? (
            <div className="flex items-center gap-0.5">
              <theme.Icon className={`${sizeConfig.icon} opacity-80`} />
              <span className={sizeConfig.text}>{initials}</span>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-0.5">
              <theme.Icon className={sizeConfig.icon} />
              <span className={sizeConfig.text}>{initials}</span>
            </div>
          )}
        </div>
      )}

      {/* Distinction Category Indicator Pip */}
      {showCategoryBadge && (
        <span
          className={`absolute rounded-full ring-1 ring-white dark:ring-zinc-900 ${theme.dot} ${sizeConfig.badge}`}
          aria-hidden="true"
        />
      )}
    </div>
  );
};
