import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlarmClock,
  ChevronDown,
  CloudRain,
  Droplets,
  Headphones,
  Mic,
  Moon,
  Sparkles,
  Sun,
  Timer,
  Volume2,
  Waves,
  Wind,
  X,
} from 'lucide-react';
import type { BootstrapData } from '../api/client';
import { api } from '../api/client';
import type { Alarm, NavModule } from '../types';
import {
  AMBIENT_SOUND_PRESETS,
  ambientAudioController,
  type AmbientSoundId,
} from '../utils/ambientAudio';
import { formatTimeDisplay } from '../utils/dateLogic';
import { computeWaterMetrics } from '../utils/waterLogic';
import { IOS_SPRING_SNAPPY } from '../utils/motionPresets';
import { RefractivePanel } from './LiquidGlass';

interface DynamicIslandHubProps {
  alarm: Alarm | null;
  data: BootstrapData;
  onDismissAlarm: () => void;
  onRefresh: () => Promise<void>;
  onNavigate: (m: NavModule) => void;
  onToggleTheme: () => Promise<void>;
}

const SOUND_ICONS: Record<Exclude<AmbientSoundId, 'off'>, React.FC<{ className?: string }>> = {
  rain: CloudRain,
  ocean: Waves,
  focus: Headphones,
  breeze: Wind,
};

/**
 * Persistent iOS 27 Liquid Glass Dynamic Island & Control Center Hub:
 * - Compact Live Activity capsule at top-center (Alarm, Playing Audio, Water/Momentum)
 * - Expands into a true optical Liquid Glass Control Center sheet with procedural WebAudio soundscapes
 */
export const DynamicIslandHub: React.FC<DynamicIslandHubProps> = ({
  alarm,
  data,
  onDismissAlarm,
  onRefresh,
  onNavigate,
  onToggleTheme,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [activeSound, setActiveSound] = useState<AmbientSoundId>('off');
  const [soundVolume, setSoundVolume] = useState(0.38);
  const [addingWater, setAddingWater] = useState(false);

  const waterMetrics = computeWaterMetrics(
    data.waterIntake.totalMl ?? data.waterIntake.glasses * 250,
    data.waterIntake.goalMl ?? data.waterIntake.targetGlasses * 250
  );

  useEffect(() => {
    if (alarm) {
      setExpanded(false);
    }
  }, [alarm]);

  const handleToggleSound = (id: Exclude<AmbientSoundId, 'off'>) => {
    const next = ambientAudioController.play(id);
    setActiveSound(next);
  };

  const handleVolumeChange = (val: number) => {
    setSoundVolume(val);
    ambientAudioController.setVolume(val);
  };

  const handleQuickWater = async () => {
    if (addingWater) return;
    setAddingWater(true);
    try {
      await api.post('/api/water', { date: data.today, amountMl: 250 });
      await onRefresh();
    } finally {
      setAddingWater(false);
    }
  };

  const isLight = data.settings.theme === 'light';

  // Ringing Alarm Dynamic Island Mode
  if (alarm) {
    const icon =
      alarm.alarmType === 'water' ? (
        <Droplets className="w-4 h-4 text-cyan-400 shrink-0" />
      ) : alarm.alarmType === 'wakeup' ? (
        <Sun className="w-4 h-4 text-amber-400 shrink-0" />
      ) : (
        <AlarmClock className="w-4 h-4 text-[var(--accent)] shrink-0" />
      );

    return (
      <div className="fixed z-[9999] top-2 left-0 right-0 flex justify-center pointer-events-none px-3">
        <div
          className="dynamic-island pointer-events-auto flex items-center gap-3 px-4 py-2.5 text-white rounded-full shadow-2xl"
          role="alertdialog"
          aria-label={`Alarm: ${alarm.title || alarm.time}`}
        >
          <span className="relative shrink-0">
            <span className="absolute inset-0 rounded-full bg-[var(--accent)]/35 animate-ping" />
            {icon}
          </span>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold truncate">{alarm.title || 'Alarm'}</div>
            <div className="text-[11px] text-white/75 font-mono-num">
              {formatTimeDisplay(alarm.time, data.settings.timeFormat)}
            </div>
          </div>
          <button
            type="button"
            onClick={onDismissAlarm}
            className="shrink-0 w-7 h-7 flex items-center justify-center rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
            aria-label="Dismiss alarm"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      {expanded && (
        <div
          className="fixed inset-0 z-[9980] bg-black/20 backdrop-blur-[2px]"
          onClick={() => setExpanded(false)}
          aria-hidden="true"
        />
      )}

      <div
        className="fixed z-[9990] left-1/2 -translate-x-1/2 pointer-events-none"
        style={{ top: 'max(8px, env(safe-area-inset-top, 8px))' }}
      >
        {!expanded ? (
          <motion.div
            layout
            transition={IOS_SPRING_SNAPPY}
            className="pointer-events-auto"
          >
            <RefractivePanel
              radius="capsule"
              tone={isLight ? 'light' : 'dark'}
              blur={1}
              refraction={28}
              bezel={0.58}
              backdropMode="backdrop"
              className="shadow-xl"
            >
              <button
                type="button"
                onClick={() => setExpanded(true)}
                aria-label="Open iOS 27 Control Center & Soundscapes"
                className="px-3.5 py-1.5 flex items-center gap-2 text-[11px] font-semibold text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
              >
                {activeSound !== 'off' ? (
                  <>
                    <span className="flex items-end gap-[2px] h-3" aria-hidden="true">
                      <span className="w-[2.5px] h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span className="w-[2.5px] h-3 rounded-full bg-[var(--accent)] animate-pulse" />
                      <span className="w-[2.5px] h-1.5 rounded-full bg-sky-400 animate-pulse" />
                    </span>
                    <span className="text-emerald-600 dark:text-emerald-300">
                      {AMBIENT_SOUND_PRESETS.find((p) => p.id === activeSound)?.label}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />
                    <span className="font-mono-num">{data.dayContext.productivityScore}%</span>
                    <span className="opacity-35">•</span>
                    <span className="text-[var(--text-secondary)]">
                      {(waterMetrics.totalMl / 1000).toFixed(1)}L
                    </span>
                    <ChevronDown className="w-3 h-3 opacity-60" />
                  </>
                )}
              </button>
            </RefractivePanel>
          </motion.div>
        ) : (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={IOS_SPRING_SNAPPY}
            className="pointer-events-auto w-[332px] sm:w-[388px]"
          >
            <RefractivePanel
              radius={28}
              tone={isLight ? 'light' : 'dark'}
              blur={3}
              refraction={26}
              bezel={0.54}
              backdropMode="backdrop"
              className="shadow-2xl"
            >
              <div className="p-4 space-y-3.5 text-[var(--text-primary)]">
                {/* Control Center Header */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[var(--accent)]" />
                    <span className="text-xs font-bold tracking-tight">
                      Control Center • Raa&apos;s OS
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpanded(false)}
                    aria-label="Close Control Center"
                    className="w-7 h-7 rounded-full glass-button flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Top Quick Glass Tiles */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={onToggleTheme}
                    className="p-3 rounded-2xl glass-button text-left flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div>
                      <div className="text-[10.5px] text-[var(--text-secondary)] font-semibold">
                        Appearance
                      </div>
                      <div className="text-xs font-bold">
                        {isLight ? 'Daylight Glass' : 'Ocean Dark'}
                      </div>
                    </div>
                    {isLight ? (
                      <Sun className="w-4 h-4 text-amber-500 shrink-0" />
                    ) : (
                      <Moon className="w-4 h-4 text-sky-400 shrink-0" />
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={addingWater}
                    onClick={handleQuickWater}
                    className="p-3 rounded-2xl glass-button text-left flex items-center justify-between gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <div>
                      <div className="text-[10.5px] text-[var(--text-secondary)] font-semibold">
                        Hydration +250ml
                      </div>
                      <div className="text-xs font-bold font-mono-num">
                        {(waterMetrics.totalMl / 1000).toFixed(1)} / {(waterMetrics.goalMl / 1000).toFixed(1)} L
                      </div>
                    </div>
                    <Droplets className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  </button>
                </div>

                {/* Offline WebAudio Soundscape Deck */}
                <div className="p-3 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)] space-y-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-[var(--text-secondary)] flex items-center gap-1.5">
                      <Volume2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                      <span>Ambient Focus Audio (Offline)</span>
                    </span>
                    {activeSound !== 'off' && (
                      <button
                        type="button"
                        onClick={() => {
                          ambientAudioController.stop();
                          setActiveSound('off');
                        }}
                        className="text-rose-500 font-semibold cursor-pointer"
                      >
                        Stop
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {AMBIENT_SOUND_PRESETS.map((preset) => {
                      const Icon = SOUND_ICONS[preset.id as Exclude<AmbientSoundId, 'off'>];
                      const playing = activeSound === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            handleToggleSound(preset.id as Exclude<AmbientSoundId, 'off'>)
                          }
                          className={`px-2.5 py-2 rounded-xl text-left flex items-center gap-2 text-xs font-semibold transition-all cursor-pointer ${
                            playing
                              ? 'glass-button-primary text-white shadow-sm'
                              : 'glass-button text-[var(--text-primary)]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {activeSound !== 'off' && (
                    <div className="flex items-center gap-2 pt-1">
                      <span className="text-[10px] font-semibold text-[var(--text-secondary)]">
                        Vol
                      </span>
                      <input
                        type="range"
                        min={0.05}
                        max={1}
                        step={0.05}
                        value={soundVolume}
                        onChange={(e) => handleVolumeChange(Number(e.target.value))}
                        className="flex-1 accent-[var(--accent)] cursor-pointer"
                      />
                    </div>
                  )}
                </div>

                {/* Quick Module Launchers */}
                <div className="grid grid-cols-3 gap-2 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setExpanded(false);
                      onNavigate('notes');
                    }}
                    className="glass-button py-2 px-2 rounded-xl flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Mic className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>Diary</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExpanded(false);
                      onNavigate('focus');
                    }}
                    className="glass-button py-2 px-2 rounded-xl flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Timer className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Focus</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExpanded(false);
                      onNavigate('ai');
                    }}
                    className="glass-button py-2 px-2 rounded-xl flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-300" />
                    <span>AURAA</span>
                  </button>
                </div>
              </div>
            </RefractivePanel>
          </motion.div>
        )}
      </div>
    </>
  );
};
