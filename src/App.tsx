import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { MotionConfig, motion } from 'motion/react';
import { api, ApiError, type BootstrapData } from './api/client';
import type { Alarm, NavModule, Task } from './types';
import { MobileNav, Sidebar, TopBar } from './components/Navigation';
import { DashboardView } from './components/DashboardView';
import { AlarmRingingModal } from './components/AlarmRingingModal';
import { DynamicIslandHub } from './components/DynamicIslandHub';
import { WaterBottomSheet } from './components/WaterBottomSheet';
import { OfflineIndicator, PWAInstallModal } from './hooks/usePWAInstall';

const RoutineView = lazy(() => import('./components/RoutineView').then((m) => ({ default: m.RoutineView })));
const TasksView = lazy(() => import('./components/TasksView').then((m) => ({ default: m.TasksView })));
const AlarmsView = lazy(() => import('./components/AlarmsView').then((m) => ({ default: m.AlarmsView })));
const CalendarView = lazy(() => import('./components/CalendarView').then((m) => ({ default: m.CalendarView })));
const GoalsHabitsView = lazy(() =>
  import('./components/GoalsHabitsView').then((m) => ({ default: m.GoalsHabitsView }))
);
const StudyWorkView = lazy(() => import('./components/StudyWorkView').then((m) => ({ default: m.StudyWorkView })));
const FocusView = lazy(() => import('./components/FocusView').then((m) => ({ default: m.FocusView })));
const NotesView = lazy(() => import('./components/NotesView').then((m) => ({ default: m.NotesView })));
const AnalyticsView = lazy(() => import('./components/AnalyticsView').then((m) => ({ default: m.AnalyticsView })));
const HistoryView = lazy(() => import('./components/HistoryView').then((m) => ({ default: m.HistoryView })));
const AiAssistantView = lazy(() =>
  import('./components/AiAssistantView').then((m) => ({ default: m.AiAssistantView }))
);
const SettingsView = lazy(() => import('./components/SettingsView').then((m) => ({ default: m.SettingsView })));
const TrackersView = lazy(() => import('./components/TrackersView').then((m) => ({ default: m.TrackersView })));
const AccountModal = lazy(() => import('./components/AccountModal').then((m) => ({ default: m.AccountModal })));
const CloudHostingModal = lazy(() =>
  import('./components/CloudHostingModal').then((m) => ({ default: m.CloudHostingModal }))
);
import {
  getCachedBootstrap,
  saveCachedBootstrap,
  getOfflineMutationQueue,
  clearOfflineMutationQueue,
} from './utils/offlineStorage';
import { shouldAlarmTriggerAt } from './utils/alarmLogic';
import { startAlarmLoop, stopAlarmLoop, unlockAlarmAudio } from './utils/alarmAudio';

import { BrandLogo } from './components/BrandLogo';
import { AppleHelloSplash } from './components/brand/AppleHelloSplash';
import { CommandPalette } from './components/CommandPalette';
import { isRtlLanguage } from './utils/i18n';

function hexToRgb(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '107, 156, 255';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}

export default function App() {
  const [data, setData] = useState<BootstrapData | null>(() => {
    return getCachedBootstrap()?.data || null;
  });
  const [loading, setLoading] = useState(() => !getCachedBootstrap()?.data);
  const [error, setError] = useState('');
  const [authRequired, setAuthRequired] = useState(false);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authBusy, setAuthBusy] = useState(false);
  const [isOfflineMode, setIsOfflineMode] = useState(false);
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [activeModule, setActiveModule] = useState<NavModule>('dashboard');
  const [initializedRoute, setInitializedRoute] = useState(false);
  const [showLaunchIntro, setShowLaunchIntro] = useState(() => {
    if (typeof window === 'undefined') return false;
    return !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  });

  // Quick-action triggers from Dashboard
  const [quickTaskAdd, setQuickTaskAdd] = useState(false);
  const [taskToEdit, setTaskToEdit] = useState<Task | null>(null);
  const [quickRoutineAdd, setQuickRoutineAdd] = useState(false);
  const [quickGoalAdd, setQuickGoalAdd] = useState(false);
  const [waterSheetOpen, setWaterSheetOpen] = useState(false);
  const [initialTrackerKey, setInitialTrackerKey] = useState<string | null>(null);
  const [quickHandwritingUpload, setQuickHandwritingUpload] = useState(false);

  // Account / History, Modules Sheet, Command Palette & Install Modals
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [modulesSheetOpen, setModulesSheetOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  // Live Alarm Ringing State
  const [ringingAlarm, setRingingAlarm] = useState<Alarm | null>(null);
  const triggeredKeysRef = useRef<Set<string>>(new Set());
  const snoozedAlarmsRef = useRef<Array<{ fireAtMs: number; alarm: Alarm }>>([]);
  const mainRef = useRef<HTMLElement>(null);

  const navigateModule = useCallback((next: NavModule) => {
    setActiveModule((prev) => {
      if (prev === next) return prev;
      try {
        window.history.pushState({ mydayModule: next }, '', `?module=${next}`);
      } catch {
        // ignore history API failures in restricted contexts
      }
      return next;
    });
  }, []);

  // Support Android/browser back button for overlays and module navigation
  useEffect(() => {
    const onPopState = (e: PopStateEvent) => {
      if (commandPaletteOpen) {
        setCommandPaletteOpen(false);
        return;
      }
      if (modulesSheetOpen) {
        setModulesSheetOpen(false);
        return;
      }
      if (waterSheetOpen) {
        setWaterSheetOpen(false);
        return;
      }
      if (authModalOpen) {
        setAuthModalOpen(false);
        return;
      }
      if (installGuideOpen) {
        setInstallGuideOpen(false);
        return;
      }
      if (cloudModalOpen) {
        setCloudModalOpen(false);
        return;
      }
      const mod = (e.state as { mydayModule?: NavModule } | null)?.mydayModule;
      if (mod) {
        setActiveModule(mod);
      } else {
        const params = new URLSearchParams(window.location.search);
        const qMod = params.get('module') as NavModule | null;
        if (qMod) setActiveModule(qMod);
        else setActiveModule('dashboard');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [commandPaletteOpen, modulesSheetOpen, waterSheetOpen, authModalOpen, installGuideOpen, cloudModalOpen]);

  // Apple Liquid Glass Splash auto-completes via AppleHelloSplash callback
  useEffect(() => {
    const onReplay = () => setShowLaunchIntro(true);
    window.addEventListener('raa:replay-intro', onReplay);
    return () => window.removeEventListener('raa:replay-intro', onReplay);
  }, []);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [activeModule]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Prevent virtual keyboard from covering inputs on iPhone Safari, iOS PWA, and Android
  useEffect(() => {
    let blurTimer: number | undefined;
    const root = document.documentElement;

    const syncVisualViewport = () => {
      const vv = window.visualViewport;
      if (!vv) return;
      root.style.setProperty('--vvh', `${Math.round(vv.height)}px`);
      const kbInset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      root.style.setProperty('--kb-inset', `${kbInset}px`);
      if (kbInset > 120) {
        document.body.classList.add('keyboard-open');
      } else {
        const active = document.activeElement as HTMLElement | null;
        const isInputFocused =
          active &&
          (active.tagName === 'INPUT' ||
            active.tagName === 'TEXTAREA' ||
            active.tagName === 'SELECT' ||
            active.isContentEditable);
        if (!isInputFocused) {
          document.body.classList.remove('keyboard-open');
        }
      }
    };

    const handleFocusIn = (e: FocusEvent) => {
      if (blurTimer) {
        window.clearTimeout(blurTimer);
        blurTimer = undefined;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        document.body.classList.add('keyboard-open');
        window.setTimeout(() => {
          syncVisualViewport();
          target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 220);
      }
    };

    const handleFocusOut = () => {
      if (blurTimer) window.clearTimeout(blurTimer);
      blurTimer = window.setTimeout(() => {
        const vv = window.visualViewport;
        const kbInset = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
        const active = document.activeElement as HTMLElement | null;
        const stillInput =
          active &&
          (active.tagName === 'INPUT' ||
            active.tagName === 'TEXTAREA' ||
            active.tagName === 'SELECT' ||
            active.isContentEditable);
        if (!stillInput && kbInset <= 120) {
          document.body.classList.remove('keyboard-open');
          root.style.setProperty('--kb-inset', '0px');
        }
      }, 120);
    };

    syncVisualViewport();
    window.visualViewport?.addEventListener('resize', syncVisualViewport);
    window.visualViewport?.addEventListener('scroll', syncVisualViewport);
    window.addEventListener('focusin', handleFocusIn);
    window.addEventListener('focusout', handleFocusOut);
    return () => {
      if (blurTimer) window.clearTimeout(blurTimer);
      window.visualViewport?.removeEventListener('resize', syncVisualViewport);
      window.visualViewport?.removeEventListener('scroll', syncVisualViewport);
      window.removeEventListener('focusin', handleFocusIn);
      window.removeEventListener('focusout', handleFocusOut);
    };
  }, []);

  const refresh = useCallback(async () => {
    try {
      const res = await api.get<BootstrapData>('/api/bootstrap');
      setData(res);
      saveCachedBootstrap(res);
      setIsOfflineMode(false);
      setAuthRequired(false);
      setError('');

      // Auto-replay offline mutation queue if any
      const queue = getOfflineMutationQueue();
      if (queue.length > 0) {
        clearOfflineMutationQueue();
        Promise.allSettled(
          queue.map((m) => {
            if (m.method === 'POST') return api.post(m.endpoint, m.body);
            if (m.method === 'PUT') return api.put(m.endpoint, m.body);
            if (m.method === 'DELETE') return api.del(m.endpoint);
            return Promise.resolve();
          })
        ).then(() => {
          api.get<BootstrapData>('/api/bootstrap').then((synced) => {
            setData(synced);
            saveCachedBootstrap(synced);
          }).catch(() => {});
        });
      }

      if (!initializedRoute) {
        const params = new URLSearchParams(window.location.search);
        const modParam = params.get('module') as NavModule | null;
        if (modParam) {
          setActiveModule(modParam);
        } else if (res.settings.startupModule) {
          setActiveModule(res.settings.startupModule);
        }
        setInitializedRoute(true);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setData(null);
        setAuthRequired(true);
        setError('');
        setLoading(false);
        return;
      }
      const cached = getCachedBootstrap();
      if (cached?.data) {
        setData(cached.data);
        setIsOfflineMode(true);
        setError('');
        if (!initializedRoute) {
          setInitializedRoute(true);
        }
      } else {
        setError(err instanceof Error ? err.message : "Unable to connect to Raa's Diary server.");
      }
    } finally {
      setLoading(false);
    }
  }, [initializedRoute]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Apply liquidglass.dev tokens, 7 curated presets & dynamic CSS variables
  useEffect(() => {
    if (!data) return;
    const s = data.settings;
    const prefersLight = window.matchMedia?.('(prefers-color-scheme: light)').matches;
    const resolvedTheme = s.theme === 'system' ? (prefersLight ? 'light' : 'dark') : s.theme;
    const preset =
      s.themePreset ||
      (resolvedTheme === 'light' ? 'daylight-white' : 'ocean-blue');

    const root = document.documentElement;
    root.setAttribute('data-theme', resolvedTheme);
    root.setAttribute('data-theme-preset', preset);
    root.setAttribute('data-font-style', s.fontStyle || 'vision');
    root.lang = s.language === 'gu-en' ? 'gu' : s.language || 'en';
    root.dir = isRtlLanguage(s.language) ? 'rtl' : 'ltr';
    if (s.logoStyle) {
      localStorage.setItem('raas_logo_style', s.logoStyle);
    }
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    if (s.reducedMotion) {
      root.classList.add('reduced-motion');
    } else {
      root.classList.remove('reduced-motion');
    }

    const alpha =
      resolvedTheme === 'light'
        ? Math.max(0.70, Math.min(0.90, s.glassOpacity + 0.64))
        : Math.min(0.16, Math.max(0.065, s.glassOpacity * 0.95));
    root.style.setProperty('--glass-alpha', String(alpha));
    root.style.setProperty('--glass-alpha-hover', String(Math.min(0.95, alpha + 0.045)));
    root.style.setProperty('--glass-blur', `${Math.max(14, s.glassBlur)}px`);
    root.style.setProperty('--glass-radius', `${s.glassRadius}px`);
    const rawAccent = s.accentColor || '#0a84ff';
    const effectiveAccent =
      resolvedTheme === 'light' && rawAccent.toLowerCase() === '#6b9cff' ? '#0a84ff' : rawAccent;
    root.style.setProperty('--accent', effectiveAccent);
    root.style.setProperty('--accent-rgb', hexToRgb(effectiveAccent));
    root.style.setProperty('--lg-accent', effectiveAccent);
    root.style.setProperty('--ui-font-size', `${s.fontSize || 15}px`);

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      const bgMap: Record<string, string> = {
        'daylight-white': '#f2f6fb',
        'clear-frost': '#dbeafe',
        'ceramic-paper': '#f5f4ef',
        'ocean-blue': '#040a16',
        'obsidian-champagne': '#080706',
        'forest-jade': '#050a08',
        'rosewood-ember': '#0a0607',
      };
      themeMeta.setAttribute(
        'content',
        bgMap[preset] || (resolvedTheme === 'light' ? '#f2f6fb' : '#040a16')
      );
    }
  }, [data]);

  // Unlock Web Audio on first user interaction so iOS Safari / desktop alarms ring reliably
  useEffect(() => {
    const handleUnlock = () => {
      unlockAlarmAudio();
    };
    window.addEventListener('pointerdown', handleUnlock, { once: true, passive: true });
    window.addEventListener('touchstart', handleUnlock, { once: true, passive: true });
    window.addEventListener('keydown', handleUnlock, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('touchstart', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, []);

  const fireAlarmOverlay = useCallback(
    (alarm: Alarm) => {
      setRingingAlarm(alarm);
      if (data?.settings.notificationSound !== false) {
        startAlarmLoop(alarm.tone || 'crystal');
      }
      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        const title = `⏰ ${alarm.title}`;
        const options = {
          body: alarm.reminderNote || "Scheduled Raa's Diary reminder",
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: `mydayos-alarm-${alarm.id}`,
          renotify: true,
        };
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker
            .getRegistration()
            .then((reg) => {
              if (reg && typeof reg.showNotification === 'function') {
                return reg.showNotification(title, options);
              }
              new Notification(title, options);
              return undefined;
            })
            .catch(() => {
              try {
                new Notification(title, options);
              } catch {
                // ignore notification failure
              }
            });
        } else {
          try {
            new Notification(title, options);
          } catch {
            // ignore browser notification failures
          }
        }
      }
      api.post(`/api/alarms/${alarm.id}/triggered`).catch(() => undefined);
    },
    [data?.settings.notificationSound]
  );

  useEffect(() => {
    if (!data?.alarms) return;
    const checkAlarms = () => {
      const now = new Date();
      const tz = data.settings.timezone || 'Asia/Kolkata';
      const hhmm = new Intl.DateTimeFormat('en-GB', {
        timeZone: tz,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(now);
      const weekdayShort = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        weekday: 'short',
      }).format(now);
      const wMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      const dayOfWeek = wMap[weekdayShort] ?? now.getDay();

      // Check snoozed alarms first
      const dueSnoozeIdx = snoozedAlarmsRef.current.findIndex((s) => s.fireAtMs <= Date.now());
      if (dueSnoozeIdx !== -1) {
        const [item] = snoozedAlarmsRef.current.splice(dueSnoozeIdx, 1);
        fireAlarmOverlay({ ...item.alarm, time: hhmm });
        return;
      }

      for (const alarm of data.alarms) {
        if (!shouldAlarmTriggerAt(alarm, hhmm, dayOfWeek)) continue;
        const triggerKey = `${data.today}_${hhmm}_${alarm.id}`;
        if (triggeredKeysRef.current.has(triggerKey)) continue;
        triggeredKeysRef.current.add(triggerKey);
        fireAlarmOverlay({ ...alarm, time: hhmm });
        break;
      }
    };

    const timer = window.setInterval(checkAlarms, 10000);
    return () => window.clearInterval(timer);
  }, [data?.alarms, data?.settings.timezone, data?.today, fireAlarmOverlay]);

  const handleToggleTheme = async () => {
    if (!data) return;
    const isLightNow = data.settings.theme === 'light';
    const nextTheme = isLightNow ? 'dark' : 'light';
    const nextPreset = isLightNow ? 'ocean-blue' : 'daylight-white';
    await api.put('/api/settings', { theme: nextTheme, themePreset: nextPreset });
    await refresh();
  };

  const handleUpdateAccentColor = async (color: string) => {
    if (!data) return;
    await api.put('/api/settings', { accentColor: color });
    await refresh();
  };

  const handleMarkAllRead = async () => {
    await api.post('/api/notifications/mark-all-read');
    await refresh();
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 relative bg-[var(--background)]">
        {showLaunchIntro ? (
          <AppleHelloSplash onComplete={() => setShowLaunchIntro(false)} />
        ) : (
          <>
            <div className="ambient-canvas" />
            <div className="glass p-7 text-center space-y-3 relative z-10 flex flex-col items-center">
              <BrandLogo size="lg" />
              <div className="text-base font-bold tracking-tight">Raa&apos;s Diary</div>
              <p className="text-xs text-[var(--text-secondary)]">Loading Raa&apos;s Diary personal life operating system...</p>
            </div>
          </>
        )}
      </div>
    );
  }

  if (authRequired) {
    const handleCloudAuth = async (e: React.FormEvent) => {
      e.preventDefault();
      setAuthBusy(true);
      setError('');
      try {
        if (authMode === 'register') {
          await api.post('/api/auth/register', { name: authName, email: authEmail, password: authPassword });
        } else {
          await api.post('/api/auth/login', { email: authEmail, password: authPassword });
        }
        setAuthRequired(false);
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Authentication failed.');
      } finally {
        setAuthBusy(false);
      }
    };
    return (
      <div className="min-h-screen flex items-center justify-center p-6 ambient-stage-bg">
        <div className="ambient-canvas" />
        <form onSubmit={handleCloudAuth} className="glass p-7 max-w-md w-full space-y-4 relative z-10">
          <div className="text-center space-y-1">
            <h1 className="text-xl font-bold">Raa&apos;s Diary — Secure Access</h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Sign in to protect your personal diary, tasks, and handwriting data.
            </p>
          </div>
          {error && <div className="text-xs text-[var(--danger)] text-center">{error}</div>}
          {authMode === 'register' && (
            <input
              type="text"
              required
              value={authName}
              onChange={(e) => setAuthName(e.target.value)}
              placeholder="Your name"
              className="glass-input w-full px-3.5 py-2.5 text-sm"
            />
          )}
          <input
            type="email"
            required
            value={authEmail}
            onChange={(e) => setAuthEmail(e.target.value)}
            placeholder="Email address"
            className="glass-input w-full px-3.5 py-2.5 text-sm"
          />
          <input
            type="password"
            required
            minLength={6}
            value={authPassword}
            onChange={(e) => setAuthPassword(e.target.value)}
            placeholder="Password (min 6 chars)"
            className="glass-input w-full px-3.5 py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={authBusy}
            className="glass-button-primary w-full py-2.5 text-sm font-semibold cursor-pointer"
          >
            {authBusy ? 'Please wait...' : authMode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
          <button
            type="button"
            onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}
            className="w-full text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {authMode === 'login' ? 'Need an account? Create one' : 'Already have an account? Sign in'}
          </button>
        </form>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="ambient-canvas" />
        <div className="glass p-8 max-w-md text-center space-y-4 relative z-10">
          <div className="text-lg font-bold text-[var(--danger)]">Connection Error</div>
          <p className="text-xs text-[var(--text-secondary)]">{error || 'Unable to load workspace.'}</p>
          <button type="button" onClick={refresh} className="glass-button-primary px-5 py-2.5 text-xs font-semibold">
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion={data.settings.reducedMotion ? 'always' : 'user'}>
      <div
        data-lg-backdrop=""
        className="h-[100dvh] max-md:h-[100dvh] md:min-h-screen flex flex-col lg:flex-row relative ambient-stage-bg overflow-x-clip"
      >
        {/* Original Bespoke Startup Launch Ritual */}
        {showLaunchIntro && !data.settings.reducedMotion && data.settings.launchSplashStyle !== 'off' && (
          <AppleHelloSplash
            onComplete={() => setShowLaunchIntro(false)}
            style={data.settings.launchSplashStyle || 'signature'}
            userName={data.user.name}
            logoStyle={data.settings.logoStyle}
          />
        )}

        {/* Ambient Midnight Aurora & Fire Glow Lighting Background (Hidden on mobile for 60fps smoothness) */}
        <div className="ambient-canvas" aria-hidden="true">
          <div
            className="ambient-orb hidden md:block"
            style={{ width: 440, height: 440, top: '-10%', left: '8%', background: 'var(--accent)' }}
          />
          <div
            className="ambient-orb hidden md:block"
            style={{
              width: 380,
              height: 380,
              top: '18%',
              right: '10%',
              background: '#ff5722',
              opacity: 0.18,
              animationDelay: '-5s',
            }}
          />
          <div
            className="ambient-orb hidden md:block"
            style={{
              width: 390,
              height: 390,
              bottom: '2%',
              right: '6%',
              background: 'var(--accent-secondary)',
              animationDelay: '-8s',
            }}
          />
          <div
            className="ambient-orb hidden md:block"
            style={{
              width: 300,
              height: 300,
              top: '38%',
              left: '42%',
              background: 'var(--accent-cyan)',
              opacity: 0.24,
              animationDelay: '-15s',
            }}
          />
        </div>

      {/* Desktop Glass Sidebar */}
      <Sidebar
        active={activeModule}
        onSelect={navigateModule}
        user={data.user}
        settings={data.settings}
        onOpenAuth={() => setAuthModalOpen(true)}
      />

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col relative z-10">
        <TopBar
          active={activeModule}
          today={data.today}
          user={data.user}
          settings={data.settings}
          notifications={data.notifications}
          onToggleTheme={handleToggleTheme}
          onUpdateAccentColor={handleUpdateAccentColor}
          onMarkAllRead={handleMarkAllRead}
          onSelectModule={navigateModule}
          onOpenAuth={() => setAuthModalOpen(true)}
          onOpenInstallGuide={() => setInstallGuideOpen(true)}
          onOpenModulesMenu={() => setModulesSheetOpen(true)}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        />

        <main
          ref={mainRef}
          className={`flex-1 min-h-0 w-full max-w-[1440px] mx-auto overflow-y-auto overscroll-y-contain overflow-x-clip mobile-scroll-area no-scrollbar px-2.5 sm:px-6 lg:p-8 pt-2 ${
            activeModule === 'ai'
              ? 'ai-active pb-[calc(14px+env(safe-area-inset-bottom))] lg:pb-8 flex flex-col'
              : 'pb-[calc(86px+env(safe-area-inset-bottom))] lg:pb-10'
          }`}
        >
          {/* Clean High-Contrast Offline Pill */}
          {isOfflineMode && (
            <div className="mb-3 px-3.5 py-2 rounded-2xl bg-slate-900/85 dark:bg-white/10 text-white border border-white/15 backdrop-blur-md flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                <span>Offline Cache Active — local data is safe.</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={refresh}
                  className="px-2.5 py-1 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-[11px] cursor-pointer"
                >
                  Reconnect
                </button>
              </div>
            </div>
          )}

          <Suspense
            fallback={
              <div className="glass p-8 text-center text-xs text-[var(--text-secondary)]">
                Loading workspace module...
              </div>
            }
          >
          <motion.div
            key={activeModule}
            initial={{ opacity: 0.01, y: 8, scale: 0.992 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30, mass: 0.8 }}
            className={`w-full max-w-full min-w-0 ${activeModule === 'ai' ? 'flex-1 h-full flex flex-col' : ''}`}
          >
            {activeModule === 'dashboard' && (
              <DashboardView
                data={data}
                onRefresh={refresh}
                onNavigate={navigateModule}
                onOpenWaterSheet={() => setWaterSheetOpen(true)}
                onOpenWaterTracker={() => {
                  setInitialTrackerKey('water');
                  navigateModule('trackers');
                }}
                onOpenModulesMenu={() => setModulesSheetOpen(true)}
                onQuickAddTask={() => {
                  setQuickTaskAdd(true);
                  navigateModule('tasks');
                }}
                onQuickAddRoutine={() => {
                  setQuickRoutineAdd(true);
                  navigateModule('routine');
                }}
                onQuickAddGoal={() => {
                  setQuickGoalAdd(true);
                  navigateModule('goals');
                }}
                onEditTask={(t) => {
                  setTaskToEdit(t);
                  navigateModule('tasks');
                }}
                onOpenHandwritingUpload={() => {
                  setQuickHandwritingUpload(true);
                  navigateModule('notes');
                }}
              />
            )}

            {activeModule === 'routine' && (
              <RoutineView
                data={data}
                onRefresh={refresh}
                externalAddOpen={quickRoutineAdd}
                onCloseExternalAdd={() => setQuickRoutineAdd(false)}
              />
            )}

            {activeModule === 'tasks' && (
              <TasksView
                data={data}
                onRefresh={refresh}
                externalTaskToEdit={taskToEdit}
                externalAddOpen={quickTaskAdd}
                onCloseExternal={() => {
                  setTaskToEdit(null);
                  setQuickTaskAdd(false);
                }}
              />
            )}

            {activeModule === 'alarms' && (
              <AlarmsView
                data={data}
                onRefresh={refresh}
                onTestTriggerAlarm={(alarm) => fireAlarmOverlay(alarm)}
              />
            )}

            {activeModule === 'calendar' && <CalendarView data={data} onRefresh={refresh} />}

            {activeModule === 'trackers' && (
              <TrackersView
                data={data}
                onRefresh={refresh}
                initialTrackerKey={initialTrackerKey}
                onClearInitialTracker={() => setInitialTrackerKey(null)}
                onOpenAlarms={() => navigateModule('alarms')}
              />
            )}

            {activeModule === 'goals' && (
              <GoalsHabitsView
                data={data}
                onRefresh={refresh}
                externalAddGoalOpen={quickGoalAdd}
                onCloseExternalAddGoal={() => setQuickGoalAdd(false)}
              />
            )}

            {activeModule === 'study' && <StudyWorkView mode="study" data={data} onRefresh={refresh} />}
            {activeModule === 'work' && <StudyWorkView mode="work" data={data} onRefresh={refresh} />}
            {activeModule === 'focus' && <FocusView data={data} onRefresh={refresh} />}
            {activeModule === 'notes' && (
              <NotesView
                data={data}
                onRefresh={refresh}
                externalOpenHandwriting={quickHandwritingUpload}
                onClearExternalHandwriting={() => setQuickHandwritingUpload(false)}
              />
            )}
            {activeModule === 'analytics' && <AnalyticsView data={data} />}
            {activeModule === 'history' && <HistoryView data={data} onRefresh={refresh} />}
            {activeModule === 'ai' && (
              <AiAssistantView data={data} onRefresh={refresh} onNavigate={navigateModule} />
            )}
            {activeModule === 'settings' && (
              <SettingsView
                data={data}
                onRefresh={refresh}
                onOpenAuth={() => setAuthModalOpen(true)}
                onOpenCloudGuide={() => setCloudModalOpen(true)}
              />
            )}
          </motion.div>
          </Suspense>
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <MobileNav
        active={activeModule}
        onSelect={navigateModule}
        user={data.user}
        settings={data.settings}
        modulesSheetOpen={modulesSheetOpen}
        onSetModulesSheetOpen={setModulesSheetOpen}
        onToggleTheme={handleToggleTheme}
        onOpenAuth={() => setAuthModalOpen(true)}
        onOpenInstallGuide={() => setInstallGuideOpen(true)}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
      />
      <OfflineIndicator />

      <AlarmRingingModal
        alarm={ringingAlarm}
        timeFormat={data.settings.timeFormat}
        onDismiss={() => {
          stopAlarmLoop();
          setRingingAlarm(null);
        }}
        onSnooze={(mins) => {
          stopAlarmLoop();
          if (ringingAlarm) {
            snoozedAlarmsRef.current.push({
              fireAtMs: Date.now() + mins * 60 * 1000,
              alarm: ringingAlarm,
            });
          }
          setRingingAlarm(null);
        }}
        onDrinkWaterAndDismiss={async () => {
          stopAlarmLoop();
          setRingingAlarm(null);
          await api.post('/api/water', { date: data.today, amountMl: 250 });
          await refresh();
        }}
      />

      {/* Persistent iOS 27 Dynamic Island & Expandable Control Center Hub */}
      <DynamicIslandHub
        alarm={ringingAlarm}
        data={data}
        onDismissAlarm={() => {
          stopAlarmLoop();
          setRingingAlarm(null);
        }}
        onRefresh={refresh}
        onNavigate={navigateModule}
        onToggleTheme={handleToggleTheme}
      />

      <WaterBottomSheet
        open={waterSheetOpen}
        onClose={() => setWaterSheetOpen(false)}
        waterIntake={data.waterIntake}
        today={data.today}
        onLogged={refresh}
        onOpenFullTracker={() => {
          setInitialTrackerKey('water');
          navigateModule('trackers');
        }}
        onOpenWaterAlarms={() => {
          setWaterSheetOpen(false);
          navigateModule('alarms');
        }}
      />

      <Suspense fallback={null}>
        {authModalOpen && (
          <AccountModal
            open={authModalOpen}
            onClose={() => setAuthModalOpen(false)}
            data={data}
            onRefresh={refresh}
            onNavigate={navigateModule}
          />
        )}
      </Suspense>

      <PWAInstallModal
        open={installGuideOpen}
        onClose={() => setInstallGuideOpen(false)}
      />

      <Suspense fallback={null}>
        {cloudModalOpen && (
          <CloudHostingModal
            open={cloudModalOpen}
            onClose={() => setCloudModalOpen(false)}
          />
        )}
      </Suspense>

      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        data={data}
        onNavigate={navigateModule}
        onQuickWater250={async () => {
          await api.post('/api/water', { date: data.today, amountMl: 250 });
          await refresh();
        }}
        onQuickAddTask={() => {
          setQuickTaskAdd(true);
          navigateModule('tasks');
        }}
        onQuickAddRoutine={() => {
          setQuickRoutineAdd(true);
          navigateModule('routine');
        }}
        onToggleTheme={handleToggleTheme}
        onOpenInstallGuide={() => setInstallGuideOpen(true)}
      />
      </div>
    </MotionConfig>
  );
}
