import type { SVGProps } from 'react';
import React, { useId, useState } from 'react';
import type { LogoStyle } from '../../types';

interface LuxuryRaaMarkProps extends SVGProps<SVGSVGElement> {
  size?: number;
  title?: string;
  className?: string;
  variant?: LogoStyle;
}

/**
 * Precision Apple Liquid Glass Emblem Suite for MY DAY OS (Raa's Diary):
 * - 'crest' (Signature Glass — default): displays the unified HD squircle brand mark (`/brand-mark.png`)
 *   matching the Desktop .exe, PWA icon, and Favicon across every surface.
 * - 'nib' / 'arc': crisp high-contrast sapphire squircle geometric alternatives.
 */
export const LuxuryRaaCrownMark: React.FC<LuxuryRaaMarkProps> = ({
  size = 48,
  title = "MY DAY OS — Raa's Diary",
  className = '',
  variant,
  ...props
}) => {
  const uid = useId().replace(/:/g, '');
  const [imgFailed, setImgFailed] = useState(false);

  const activeVariant: LogoStyle =
    variant ||
    (typeof window !== 'undefined'
      ? (localStorage.getItem('raas_logo_style') as LogoStyle) || 'crest'
      : 'crest');

  if (!imgFailed) {
    return (
      <img
        src="/brand-mark.png"
        alt={title}
        width={size}
        height={size}
        onError={() => setImgFailed(true)}
        style={{ width: size, height: size }}
        className={`shrink-0 select-none rounded-[24%] object-cover ring-1 ring-white/25 dark:ring-white/20 shadow-[0_4px_14px_rgba(56,189,248,0.28)] ${className}`}
      />
    );
  }

  const gradId = `mdo-grad-${uid}`;
  const bgId = `mdo-bg-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={title}
      className={`shrink-0 select-none ${className}`}
      {...props}
    >
      <title>{title}</title>
      <defs>
        <linearGradient id={bgId} x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#16284d" />
          <stop offset="100%" stopColor="#091124" />
        </linearGradient>
        <linearGradient id={gradId} x1="6" y1="6" x2="26" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7dd3fc" />
          <stop offset="52%" stopColor="var(--accent, #38bdf8)" />
          <stop offset="100%" stopColor="var(--accent-secondary, #a78bfa)" />
        </linearGradient>
      </defs>

      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="7.5"
        fill={`url(#${bgId})`}
        stroke="white"
        strokeOpacity="0.22"
        strokeWidth="1"
      />

      {activeVariant === 'arc' ? (
        <>
          <path
            d="M7.5 11.8C12 8.2 20 8.2 24.5 11.8"
            stroke="#f8fafc"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M7.5 17C12.2 13.4 19.8 13.4 24.5 17"
            stroke={`url(#${gradId})`}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M10.5 22C13.8 19.5 18.2 19.5 21.5 22"
            stroke="#bae6fd"
            strokeOpacity="0.7"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </>
      ) : (
        <g transform="rotate(38 16 16)">
          <path
            d="M16 5.2L22.6 14.5L19.8 25H12.2L9.4 14.5L16 5.2Z"
            fill={`url(#${gradId})`}
            fillOpacity="0.34"
            stroke="#e0f2fe"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M16 5.5V15.8" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="16" cy="18" r="2.2" fill={`url(#${gradId})`} stroke="#ffffff" strokeWidth="0.9" />
        </g>
      )}
    </svg>
  );
};
