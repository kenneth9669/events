import React from 'react';

export interface LogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  subtitle?: string;
  className?: string;
  hideSubtitleOnMobile?: boolean;
}

export const Logo: React.FC<LogoProps> = ({
  size = 'md',
  showWordmark = true,
  subtitle = 'Events & Tournaments',
  className = '',
  hideSubtitleOnMobile = false,
}) => {
  const iconDimensions = {
    sm: 'w-6 h-6',
    md: 'w-8 h-8',
    lg: 'w-10 h-10',
  }[size];

  const titleSizes = {
    sm: 'text-xs',
    md: 'text-sm',
    lg: 'text-base font-extrabold',
  }[size];

  const subtitleSizes = {
    sm: 'text-[9px]',
    md: 'text-[10px]',
    lg: 'text-[11px]',
  }[size];

  return (
    <div className={`flex items-center gap-2.5 select-none ${className}`}>
      {/* Dynamic M-Emblem (Torch & Tournament Wings) */}
      <div className={`relative shrink-0 ${iconDimensions} rounded-[6px] overflow-hidden shadow-xs flex items-center justify-center bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 p-1`}>
        <svg
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full text-white"
        >
          {/* Left Wing / Pillar */}
          <path
            d="M4 26V8L11 15V26H4Z"
            fill="currentColor"
            fillOpacity="0.95"
          />
          {/* Right Wing / Pillar */}
          <path
            d="M28 26V8L21 15V26H28Z"
            fill="currentColor"
            fillOpacity="0.95"
          />
          {/* Central Apex / Flame / Trophy Shield forming M */}
          <path
            d="M16 5L20.5 13H11.5L16 5Z"
            fill="#FBBF24"
          />
          <path
            d="M11.5 14L16 21L20.5 14L16 10L11.5 14Z"
            fill="#FFFFFF"
          />
          {/* Base Platform */}
          <rect
            x="7"
            y="26"
            width="18"
            height="2"
            rx="1"
            fill="#FFFFFF"
            fillOpacity="0.8"
          />
        </svg>
      </div>

      {showWordmark && (
        <div className="flex flex-col justify-center leading-none">
          <div className={`font-heading font-bold tracking-tight text-[var(--text-primary)] ${titleSizes}`}>
            MAGSAYSAY
          </div>
          {subtitle && (
            <div className={`font-sans font-semibold tracking-wider uppercase text-[var(--text-muted)] ${subtitleSizes} mt-0.5 truncate max-w-[130px] sm:max-w-none ${hideSubtitleOnMobile ? 'hidden sm:block' : ''}`}>
              {subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
