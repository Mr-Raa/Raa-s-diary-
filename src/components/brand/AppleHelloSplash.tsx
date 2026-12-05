import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import type { LaunchSplashStyle, LogoStyle } from '../../types';
import { LuxuryRaaCrownMark } from './LuxuryRaaCrownMark';

interface AppleHelloSplashProps {
  onComplete: () => void;
  durationMs?: number;
  style?: LaunchSplashStyle;
  userName?: string;
  logoStyle?: LogoStyle;
}

/**
 * Original Bespoke Launch Splash Ritual for Raa's Diary:
 * Replaces Apple's "hello" copy with original signature options selectable in Settings:
 * - "signature": Continuous ink calligraphy stroke + Raa's Diary Crest
 * - "horizon": Warm Solar/Oceanic Horizon + time-aware Suprabhat / Good Morning greeting
 * - "aura": Minimalist AURAA acoustic voice wave pulse
 * - "off": Immediate skip
 */
export const AppleHelloSplash: React.FC<AppleHelloSplashProps> = ({
  onComplete,
  durationMs = 2100,
  style = 'signature',
  userName = 'Raa',
  logoStyle,
}) => {
  const [phase, setPhase] = useState<'draw' | 'reveal' | 'exit'>('draw');

  useEffect(() => {
    if (style === 'off') {
      onComplete();
      return;
    }

    const t1 = window.setTimeout(() => setPhase('reveal'), 1050);
    const t2 = window.setTimeout(() => setPhase('exit'), durationMs - 360);
    const t3 = window.setTimeout(() => onComplete(), durationMs);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [durationMs, onComplete, style]);

  if (style === 'off') return null;

  const hour = new Date().getHours();
  const timeGreeting =
    hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';

  return (
    <AnimatePresence>
      {phase !== 'exit' && (
        <motion.div
          key="raa-launch-splash"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.03 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          onClick={onComplete}
          className="fixed inset-0 z-[99999] flex flex-col items-center justify-center bg-[var(--background)] text-[var(--text-primary)] select-none cursor-pointer overflow-hidden px-4"
          style={{
            paddingTop: 'env(safe-area-inset-top, 24px)',
            paddingBottom: 'env(safe-area-inset-bottom, 24px)',
          }}
          aria-label="Welcome to Raa's Diary"
        >
          {/* Ambient Soft Radial Tint */}
          <div
            className="absolute w-[340px] h-[340px] sm:w-[480px] sm:h-[480px] rounded-full blur-[90px] pointer-events-none opacity-25"
            style={{
              background:
                'radial-gradient(circle, rgba(var(--accent-rgb), 0.55) 0%, rgba(56, 189, 248, 0.25) 55%, transparent 100%)',
            }}
          />

          <div className="relative z-10 flex flex-col items-center justify-center text-center max-w-sm sm:max-w-md w-full">
            {phase === 'draw' && (
              <motion.div
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.35 }}
                className="flex flex-col items-center justify-center py-6 space-y-4"
              >
                {style === 'aura' ? (
                  <svg viewBox="0 0 220 68" className="w-56 h-auto" fill="none">
                    <motion.path
                      d="M10 34 Q 35 8, 60 34 T 110 34 T 160 34 T 210 34"
                      stroke="var(--accent)"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      initial={{ pathLength: 0, opacity: 0.3 }}
                      animate={{ pathLength: 1, opacity: 1 }}
                      transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                    />
                    <motion.path
                      d="M10 34 Q 45 58, 80 34 T 150 34 T 210 34"
                      stroke="var(--accent-cyan)"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeOpacity="0.65"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 0.95, ease: [0.22, 1, 0.36, 1] }}
                    />
                  </svg>
                ) : style === 'horizon' ? (
                  <div className="flex flex-col items-center gap-3">
                    <LuxuryRaaCrownMark size={60} variant={logoStyle} />
                    <div className="text-2xl sm:text-3xl font-bold tracking-tight font-display">
                      {timeGreeting}, {userName}
                    </div>
                  </div>
                ) : (
                  /* Default Original "signature": Handwritten fountain-pen ribbon flourish */
                  <svg viewBox="0 0 260 88" className="w-60 sm:w-72 h-auto overflow-visible" fill="none">
                    <defs>
                      <linearGradient id="raa-sig-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="var(--accent)" />
                        <stop offset="55%" stopColor="var(--accent-cyan)" />
                        <stop offset="100%" stopColor="var(--text-primary)" />
                      </linearGradient>
                    </defs>
                    <motion.path
                      d="M28 58 C 36 22, 62 16, 56 46 C 50 74, 30 62, 54 44 C 76 28, 92 22, 84 48 C 78 66, 98 64, 114 44 C 128 26, 134 52, 146 50 C 160 48, 174 26, 184 44 C 194 60, 212 46, 232 42"
                      stroke="url(#raa-sig-grad)"
                      strokeWidth="3.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={{ pathLength: 0, opacity: 0.25 }}
                      animate={{ pathLength: 1, opacity: 1 }}
                      transition={{ duration: 0.95, ease: [0.65, 0, 0.35, 1] }}
                    />
                  </svg>
                )}

                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.25, duration: 0.4 }}
                  className="text-xs tracking-[0.26em] uppercase text-[var(--text-secondary)] font-semibold"
                >
                  {style === 'horizon' ? "Raa's Diary · Sanctuary" : `${timeGreeting}, ${userName}`}
                </motion.div>
              </motion.div>
            )}

            {phase === 'reveal' && (
              <motion.div
                initial={{ opacity: 0, scale: 0.92, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 1.04 }}
                transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                className="flex flex-col items-center gap-3.5"
              >
                <LuxuryRaaCrownMark size={76} variant={logoStyle} />

                <div className="flex flex-col items-center gap-1">
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight font-display">
                    Raa&apos;s Diary
                  </h1>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)] font-medium tracking-wide">
                    Voice Handwriting · Personal Life OS
                  </p>
                </div>

                <motion.div
                  initial={{ width: 0, opacity: 0 }}
                  animate={{ width: 72, opacity: 1 }}
                  transition={{ delay: 0.08, duration: 0.5, ease: 'easeOut' }}
                  className="h-1 rounded-full bg-[var(--accent)] mt-1"
                />
              </motion.div>
            )}
          </div>

          <div className="absolute bottom-6 sm:bottom-8 text-[11px] text-[var(--text-muted)] tracking-widest uppercase">
            Tap anywhere to continue
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default AppleHelloSplash;
