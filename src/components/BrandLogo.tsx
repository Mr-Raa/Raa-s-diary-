import React from 'react';
import type { LogoStyle } from '../types';
import { LuxuryRaaCrownMark } from './brand/LuxuryRaaCrownMark';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  subtitle?: string;
  labelOverride?: string;
  animated?: boolean;
  variant?: LogoStyle;
}

/**
 * BrandLogo — Pure Minimalist Flat Golden-Ratio Identity:
 * Zero blurred containers or glass clutter around the logomark.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  showText = false,
  subtitle,
  labelOverride,
  animated = false,
  variant,
}) => {
  const pixelSize =
    size === 'xl' ? 58 : size === 'lg' ? 44 : size === 'sm' ? 28 : 34;

  return (
    <div className="flex items-center gap-2.5 min-w-0 shrink-0 select-none text-[var(--text-primary)]">
      <div
        className={`relative shrink-0 flex items-center justify-center ${
          animated ? 'transition-transform duration-300 hover:scale-105 active:scale-95' : ''
        }`}
        aria-hidden="true"
      >
        <LuxuryRaaCrownMark size={pixelSize} variant={variant} />
      </div>

      {showText && (
        <div className="min-w-0">
          <div
            className={`font-display font-bold tracking-tight whitespace-nowrap truncate leading-tight ${
              size === 'xl'
                ? 'text-xl'
                : size === 'lg'
                  ? 'text-lg'
                  : size === 'sm'
                    ? 'text-[15px]'
                    : 'text-[15.5px]'
            }`}
          >
            {labelOverride || "Raa's Diary"}
          </div>
          {subtitle !== '' && (
            <div className="text-[11px] text-[var(--text-muted)] whitespace-nowrap truncate">
              {subtitle ?? 'Personal Life OS'}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default BrandLogo;
