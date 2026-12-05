import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import {
  Activity,
  AlarmClock,
  Bell,
  BookOpen,
  Briefcase,
  Calendar as CalendarIcon,
  Check,
  CheckSquare,
  Clock,
  Droplets,
  FileText,
  History,
  Home,
  LayoutGrid,
  Lock,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings as SettingsIcon,
  Sparkles,
  Sun,
  Target,
  Timer,
  Unlock,
  User,
  X,
} from 'lucide-react';
import type { AppNotification, AppSettings, NavModule, UserProfile } from '../types';
import { formatDateReadable } from '../utils/dateLogic';
import { getNavLabel, t } from '../utils/i18n';
import { PWAInstallButton } from '../hooks/usePWAInstall';
import { BrandLogo } from './BrandLogo';

export interface NavItem {
  id: NavModule;
  label: string;
  mobileLabel?: string;
  group: 'primary' | 'secondary';
  icon: React.ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Home', mobileLabel: 'Home', group: 'primary', icon: Home },
  { id: 'routine', label: 'My Routine', mobileLabel: 'Routine', group: 'primary', icon: Clock },
  { id: 'tasks', label: 'Tasks', mobileLabel: 'Tasks', group: 'primary', icon: CheckSquare },
  { id: 'calendar', label: 'Calendar', mobileLabel: 'Calendar', group: 'primary', icon: CalendarIcon },
  { id: 'notes', label: 'Notes & Diary', mobileLabel: 'Diary', group: 'primary', icon: FileText },
  { id: 'goals', label: 'Goals & Habits', mobileLabel: 'Goals', group: 'primary', icon: Target },
  { id: 'focus', label: 'Focus Mode', mobileLabel: 'Focus', group: 'primary', icon: Timer },
  { id: 'ai', label: 'AURAA AI', mobileLabel: 'AURAA', group: 'primary', icon: Sparkles },
  { id: 'analytics', label: 'Analytics', mobileLabel: 'Analytics', group: 'primary', icon: Activity },
  { id: 'trackers', label: 'Trackers', mobileLabel: 'Trackers', group: 'secondary', icon: Droplets },
  { id: 'study', label: 'Study', mobileLabel: 'Study', group: 'secondary', icon: BookOpen },
  { id: 'work', label: 'Work', mobileLabel: 'Work', group: 'secondary', icon: Briefcase },
  { id: 'alarms', label: 'Alarms', mobileLabel: 'Alarms', group: 'secondary', icon: AlarmClock },
  { id: 'history', label: 'History', mobileLabel: 'History', group: 'secondary', icon: History },
  { id: 'settings', label: 'Settings', mobileLabel: 'Settings', group: 'secondary', icon: SettingsIcon },
];

export const MOBILE_PRIMARY_TABS: NavModule[] = [
  'dashboard',
  'routine',
  'tasks',
  'notes',
];

interface LiveClockProps {
  timezone: string;
  timeFormat: '12h' | '24h';
}

const LiveClock: React.FC<LiveClockProps> = React.memo(({ timezone, timeFormat }) => {
  const [clock, setClock] = useState('');

  useEffect(() => {
    const updateClock = () => {
      try {
        const formatted = new Intl.DateTimeFormat('en-IN', {
          timeZone: timezone || 'Asia/Kolkata',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: timeFormat === '12h',
        }).format(new Date());
        setClock(formatted);
      } catch {
        setClock(new Date().toLocaleTimeString());
      }
    };

    const isWide =
      typeof window !== 'undefined' ? window.matchMedia('(min-width: 640px)').matches : true;
    if (!isWide) return;

    updateClock();
    const t = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(t);
  }, [timezone, timeFormat]);

  if (!clock) return null;

  return (
    <div
      className="hidden sm:block font-mono-num text-[11px] font-semibold text-[var(--text-secondary)] whitespace-nowrap"
      aria-label="Live clock"
    >
      {clock}
    </div>
  );
});
LiveClock.displayName = 'LiveClock';

interface SidebarProps {
  active: NavModule;
  onSelect: (m: NavModule) => void;
  user: UserProfile;
  settings: AppSettings;
  onOpenAuth?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ active, onSelect, user, settings, onOpenAuth }) => {
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('myday_sidebar_collapsed') === 'true';
  });

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('myday_sidebar_collapsed', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const primaryItems = NAV_ITEMS.filter((i) => i.group === 'primary');
  const secondaryItems = NAV_ITEMS.filter((i) => i.group === 'secondary');

  const renderSidebarItem = (item: NavItem) => {
    const Icon = item.icon;
    const isActive = active === item.id;
    const itemLabel = getNavLabel(item.id, settings.language, 'full');
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onSelect(item.id)}
        aria-current={isActive ? 'page' : undefined}
        aria-label={itemLabel}
        title={collapsed ? itemLabel : undefined}
        className={`relative w-full flex items-center ${
          collapsed ? 'justify-center px-2' : 'gap-3 px-3'
        } py-2.5 rounded-xl text-sm font-medium text-left whitespace-nowrap transition-colors cursor-pointer ${
          isActive
            ? 'text-[var(--text-primary)] font-semibold'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
        }`}
      >
        {isActive && (
          <motion.span
            layoutId="sidebar-liquid-pill"
            transition={
              settings.reducedMotion
                ? { duration: 0.01 }
                : { type: 'spring', stiffness: 440, damping: 32 }
            }
            className="absolute inset-0 rounded-xl glass-active-pill -z-10"
            aria-hidden="true"
          />
        )}
        <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[var(--accent)]' : ''}`} />
        {!collapsed && <span className="truncate">{itemLabel}</span>}
      </button>
    );
  };

  return (
    <aside
      className={`hidden lg:flex flex-col shrink-0 h-screen sticky top-0 glass-sidebar z-20 py-4 justify-between transition-[width] duration-200 ${
        collapsed ? 'w-[76px] px-2.5' : 'w-[248px] px-3.5'
      }`}
      aria-label="Primary navigation"
    >
      <div className="space-y-4 overflow-y-auto no-scrollbar pr-0.5 min-h-0">
        <div className={`flex items-center ${collapsed ? 'flex-col gap-2.5' : 'justify-between gap-2 px-1.5'}`}>
          <BrandLogo
            size={collapsed ? 'sm' : 'md'}
            showText={!collapsed}
            subtitle="Personal Life OS"
            variant={settings.logoStyle}
          />
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-8 h-8 rounded-xl bg-slate-900/[0.05] hover:bg-slate-900/[0.10] dark:bg-white/[0.06] dark:hover:bg-white/[0.12] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0 cursor-pointer transition-colors"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        <nav className="space-y-1" aria-label="Primary modules">
          {primaryItems.map(renderSidebarItem)}
        </nav>

        <div className="pt-2 border-t border-[var(--glass-border-subtle)] space-y-1">
          {!collapsed && (
            <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {t(settings.language, 'workspaceTools')}
            </div>
          )}
          {secondaryItems.map(renderSidebarItem)}
        </div>
      </div>

      <div className="pt-3 border-t border-[var(--glass-border-subtle)] px-0.5">
        <button
          type="button"
          onClick={() => (onOpenAuth ? onOpenAuth() : onSelect('settings'))}
          title={collapsed ? `${user.name} (${user.email})` : undefined}
          aria-label="Account and Profile"
          className={`w-full flex items-center ${
            collapsed ? 'justify-center p-2' : 'gap-3 p-2.5'
          } rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.06] transition-colors text-left cursor-pointer`}
        >
          <div className="w-8 h-8 rounded-full bg-[var(--accent)]/15 border border-[var(--accent)]/30 flex items-center justify-center shrink-0 text-[var(--accent)]">
            <User className="w-4 h-4 text-[var(--accent)]" />
          </div>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold truncate">{user.name}</div>
              <div className="text-[11px] text-[var(--text-muted)] truncate">{user.email}</div>
            </div>
          )}
        </button>
      </div>
    </aside>
  );
};

export const THEME_PRESETS = [
  { name: 'Royal Blue', hex: '#6b9cff' },
  { name: 'Lavender Violet', hex: '#a78bfa' },
  { name: 'Neon Cyan', hex: '#38bdf8' },
  { name: 'Emerald Mint', hex: '#55d6a5' },
  { name: 'Warm Amber', hex: '#f5bb68' },
  { name: 'Rose Coral', hex: '#f43f5e' },
  { name: 'Hot Pink', hex: '#ec4899' },
  { name: 'Forest Green', hex: '#10b981' },
  { name: 'Sunset Orange', hex: '#f97316' },
];

interface TopBarProps {
  active: NavModule;
  today: string;
  user: UserProfile;
  settings: AppSettings;
  notifications: AppNotification[];
  onToggleTheme: () => void;
  onUpdateAccentColor?: (color: string) => void;
  onMarkAllRead: () => void;
  onSelectModule: (m: NavModule) => void;
  onOpenAuth: () => void;
  onOpenInstallGuide?: () => void;
  onOpenModulesMenu?: () => void;
  onOpenCommandPalette?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  active,
  today,
  user,
  settings,
  notifications,
  onToggleTheme,
  onUpdateAccentColor,
  onMarkAllRead,
  onSelectModule,
  onOpenAuth,
  onOpenInstallGuide,
  onOpenModulesMenu,
  onOpenCommandPalette,
}) => {
  const [notifOpen, setNotifOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const activeItem = NAV_ITEMS.find((n) => n.id === active);

  return (
    <header className="max-lg:relative lg:sticky lg:top-0 z-30 shrink-0 glass-topbar mobile-topbar-safe max-lg:px-3 lg:px-6 lg:py-3 flex items-center justify-between gap-2 sm:gap-4">
      {/* Left: Brand / Active Module */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 lg:max-w-[38%]">
        <motion.button
          type="button"
          whileHover={settings.reducedMotion ? undefined : { scale: 1.03 }}
          whileTap={settings.reducedMotion ? undefined : { scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 460, damping: 28 }}
          onClick={() => onSelectModule('dashboard')}
          aria-label="Go to Raa's Diary Home"
          className="lg:hidden shrink-0 flex items-center min-w-0 text-left cursor-pointer"
        >
          <BrandLogo
            size="sm"
            showText
            subtitle=""
            animated
            variant={settings.logoStyle}
            labelOverride={
              active === 'dashboard'
                ? "Raa's Diary"
                : getNavLabel(active, settings.language, 'mobile')
            }
          />
        </motion.button>
        <span className="hidden lg:inline text-sm font-semibold tracking-tight whitespace-nowrap truncate">
          {getNavLabel(active, settings.language, 'full')}
        </span>

        {/* Unified Date & Clock Capsule docked beside title so top-center remains clear for Dynamic Island */}
        <div className="hidden xl:flex items-center gap-2 px-3 py-1 rounded-full liquid-glass-pill text-[11px] text-[var(--text-secondary)] whitespace-nowrap shrink-0">
          <span className="font-medium text-[var(--text-primary)]">
            {formatDateReadable(today, settings.dateFormat)}
          </span>
          <span className="opacity-30" aria-hidden="true">|</span>
          <LiveClock timezone={settings.timezone} timeFormat={settings.timeFormat} />
        </div>
      </div>

      {/* Right: Search, Notifications, Account & AURAA */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {onOpenCommandPalette && (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label="Search workspace (Ctrl or Cmd + K)"
            title="Search & Quick Actions (Ctrl+K)"
            className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl bg-slate-900/[0.055] hover:bg-slate-900/[0.10] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-95 transition-all cursor-pointer"
          >
            <Search className="w-4 h-4 shrink-0" />
            <span className="hidden md:inline text-[11px] font-medium">{t(settings.language, 'searchShort')}</span>
            <kbd className="hidden lg:inline-flex px-1.5 py-0.5 rounded-md border border-[var(--glass-border-subtle)] text-[10px] font-mono-num opacity-75">
              ⌘K
            </kbd>
          </button>
        )}

        {/* Notifications Popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            aria-label={`Notifications (${unreadCount} unread)`}
            title={t(settings.language, 'notifications')}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-900/[0.055] hover:bg-slate-900/[0.10] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] flex items-center justify-center relative active:scale-95 transition-all cursor-pointer"
          >
            <Bell className="w-4 h-4 text-[var(--text-secondary)]" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[var(--accent)] text-white text-[10px] font-bold flex items-center justify-center">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <>
              {/* Outside-tap closer */}
              <div
                className="fixed inset-0 z-40"
                onClick={() => setNotifOpen(false)}
                aria-hidden="true"
              />
              <div className="absolute right-0 mt-2 w-80 max-w-[90vw] glass-modal p-4 z-50 space-y-3 rounded-2xl shadow-2xl">
                <div className="flex items-center justify-between border-b border-[var(--glass-border-subtle)] pb-2.5">
                  <span className="text-xs font-bold tracking-tight text-[var(--text-primary)] uppercase">{t(settings.language, 'notifications')}</span>
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onMarkAllRead();
                        setNotifOpen(false);
                      }}
                      className="text-[11px] text-[var(--accent)] hover:underline font-semibold"
                    >
                      {t(settings.language, 'markAllRead')}
                    </button>
                  )}
                </div>
                <div className="space-y-2 max-h-64 overflow-y-auto no-scrollbar">
                  {notifications.length === 0 ? (
                    <div className="py-4 text-center space-y-2">
                      <div className="w-8 h-8 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto text-emerald-500">
                        <Check className="w-4 h-4" />
                      </div>
                      <p className="text-xs font-semibold text-[var(--text-primary)]">{t(settings.language, 'allCaughtUp')}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">No pending alerts right now.</p>
                      <div className="flex justify-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            onSelectModule('tasks');
                          }}
                          className="glass-button px-2.5 py-1 text-[11px] text-[var(--accent)] font-medium"
                        >
                          View Tasks
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            onSelectModule('alarms');
                          }}
                          className="glass-button px-2.5 py-1 text-[11px] text-[var(--accent-secondary)] font-medium"
                        >
                          View Alarms
                        </button>
                      </div>
                    </div>
                  ) : (
                    notifications.slice(0, 8).map((n) => (
                      <div
                        key={n.id}
                        className={`p-2.5 rounded-xl border transition-all ${
                          n.read
                            ? 'border-[var(--glass-border-subtle)] opacity-60'
                            : 'bg-[var(--surface-elevated)] border-[var(--glass-border)]'
                        }`}
                      >
                        <div className="text-xs font-semibold text-[var(--text-primary)]">{n.title}</div>
                        <div className="text-xs text-[var(--text-secondary)] mt-0.5">{n.message}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Mobile Profile / All Modules Trigger (< lg) */}
        <button
          type="button"
          onClick={() => (onOpenModulesMenu ? onOpenModulesMenu() : onOpenAuth())}
          aria-label="Profile and All Modules"
          title="Account / Menu"
          className="lg:hidden w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-slate-900/[0.06] hover:bg-slate-900/[0.12] dark:bg-white/[0.08] dark:hover:bg-white/[0.15] border border-[var(--glass-border-subtle)] flex items-center justify-center relative active:scale-95 transition-all cursor-pointer"
        >
          <User className="w-4 h-4 text-[var(--accent)]" />
        </button>

        {/* Desktop/Tablet Account Trigger */}
        <div className="hidden lg:flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenAuth}
            aria-label="Account and Profile"
            className="min-w-[40px] min-h-[40px] px-3 rounded-xl bg-slate-900/[0.055] hover:bg-slate-900/[0.10] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] flex items-center justify-center gap-2 whitespace-nowrap transition-all cursor-pointer"
          >
            <User className="w-4 h-4 text-[var(--text-secondary)]" />
            <span className="hidden md:inline text-xs font-medium">{user.name}</span>
          </button>
        </div>

        {/* AURAA AI Quick Action Button */}
        <motion.button
          type="button"
          whileHover={{ scale: 1.05, y: -1 }}
          whileTap={{ scale: 0.93 }}
          transition={{ type: 'spring', stiffness: 460, damping: 26 }}
          onClick={() => onSelectModule('ai')}
          aria-label="Ask AURAA AI"
          className="hidden sm:flex glass-button-primary auraa-btn-animated px-3 sm:px-3.5 h-10 text-xs font-semibold items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 auraa-spark-animated" />
          <span className="relative z-10 tracking-wide">AURAA</span>
        </motion.button>
      </div>
    </header>
  );
};

interface MobileNavProps {
  active: NavModule;
  onSelect: (m: NavModule) => void;
  user?: UserProfile;
  settings: AppSettings;
  modulesSheetOpen: boolean;
  onSetModulesSheetOpen: (open: boolean) => void;
  onToggleTheme: () => void;
  onOpenAuth?: () => void;
  onOpenInstallGuide?: () => void;
  onOpenCommandPalette?: () => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({
  active,
  onSelect,
  user,
  settings,
  modulesSheetOpen,
  onSetModulesSheetOpen,
  onToggleTheme,
  onOpenAuth,
  onOpenInstallGuide,
  onOpenCommandPalette,
}) => {
  const secondaryItems = NAV_ITEMS.filter((i) => !MOBILE_PRIMARY_TABS.includes(i.id));
  const [navHidden, setNavHidden] = useState(false);
  const lastScrollTop = useRef(0);
  const isSecondaryActive = !MOBILE_PRIMARY_TABS.includes(active);

  useEffect(() => {
    if (!modulesSheetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onSetModulesSheetOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modulesSheetOpen, onSetModulesSheetOpen]);

  // Subtle auto-hide on scroll inside main content shell; reveal immediately on scroll up or idle
  useEffect(() => {
    let timeoutId: number | undefined;
    const scrollEl = document.querySelector('main');

    const handleScroll = () => {
      const currentTop = scrollEl ? scrollEl.scrollTop : window.scrollY || document.documentElement.scrollTop;
      const diff = currentTop - lastScrollTop.current;

      if (diff > 28 && currentTop > 120) {
        setNavHidden(true);
      } else if (diff < -10 || currentTop <= 24) {
        setNavHidden(false);
      }
      lastScrollTop.current = Math.max(0, currentTop);

      window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(() => {
        setNavHidden(false);
      }, 2800);
    };

    const target: EventTarget = scrollEl || window;
    target.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      target.removeEventListener('scroll', handleScroll);
      window.clearTimeout(timeoutId);
    };
  }, [active]);

  const drawerPortal =
    modulesSheetOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="lg:hidden fixed inset-0 z-[9999] bg-black/65 md:backdrop-blur-sm flex items-end justify-center"
            role="dialog"
            aria-modal="true"
            aria-label="Profile and All Modules"
            onClick={() => onSetModulesSheetOpen(false)}
          >
            <div
              className="glass-modal ios-sheet-up w-full md:max-w-xl p-4 sm:p-5 pb-[max(2rem,env(safe-area-inset-bottom))] rounded-t-[28px] max-h-[85dvh] overflow-y-auto no-scrollbar"
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="w-10 h-1 rounded-full bg-slate-400/35 mx-auto mb-3.5"
                aria-hidden="true"
              />
              <div className="flex items-center justify-between mb-3.5">
                <div className="flex items-center gap-2">
                  <LayoutGrid className="w-4 h-4 text-[var(--accent)]" />
                  <span className="text-base font-semibold">More Modules</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {onOpenCommandPalette && (
                    <button
                      type="button"
                      onClick={() => {
                        onSetModulesSheetOpen(false);
                        onOpenCommandPalette();
                      }}
                      aria-label="Search all modules and items"
                      className="glass-button w-10 h-10 flex items-center justify-center cursor-pointer"
                    >
                      <Search className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onToggleTheme}
                    aria-label={settings.theme === 'light' ? 'Switch to Dark theme' : 'Switch to Light theme'}
                    className="glass-button w-10 h-10 flex items-center justify-center cursor-pointer"
                  >
                    {settings.theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetModulesSheetOpen(false)}
                    aria-label="Close modules menu"
                    className="glass-button p-2 min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2.5 mb-3.5 p-2.5 rounded-2xl bg-slate-900/[0.045] dark:bg-white/[0.045]">
                {onOpenAuth ? (
                  <button
                    type="button"
                    onClick={() => {
                      onSetModulesSheetOpen(false);
                      onOpenAuth();
                    }}
                    className="flex items-center gap-2.5 min-w-0 text-left flex-1 py-1 px-1 cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-full bg-[var(--accent)]/15 border border-[var(--accent)]/30 flex items-center justify-center shrink-0 text-[var(--accent)]">
                      <User className="w-4 h-4 text-[var(--accent)]" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{user?.name || 'Account'}</div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                        Account &amp; Sync
                      </div>
                    </div>
                  </button>
                ) : null}
                <PWAInstallButton
                  onOpenInstallGuide={() => {
                    onSetModulesSheetOpen(false);
                    onOpenInstallGuide?.();
                  }}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pb-4">
                {secondaryItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = active === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelect(item.id);
                        onSetModulesSheetOpen(false);
                      }}
                      className={`min-h-[48px] flex items-center gap-2.5 px-3.5 py-3 rounded-2xl text-xs font-medium text-left active:scale-[0.98] transition-transform cursor-pointer ${
                        isActive ? 'glass-button-primary text-white' : 'glass-button'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{getNavLabel(item.id, settings.language, 'full')}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      {/* Floating Shrink-on-Scroll Handle when dock is compacted */}
      {navHidden && (
        <button
          type="button"
          onClick={() => setNavHidden(false)}
          aria-label="Expand navigation dock"
          className="lg:hidden fixed bottom-3 left-1/2 -translate-x-1/2 z-40 px-4 py-1.5 rounded-full glass-floating-dock flex items-center gap-2 text-[11px] font-semibold text-[var(--text-primary)] cursor-pointer shadow-xl"
        >
          <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />
          <span>{getNavLabel(active, settings.language, 'mobile')}</span>
        </button>
      )}

      <nav
        style={{
          transform: navHidden ? 'translate3d(0, 120%, 0) scale(0.92)' : 'translate3d(0, 0, 0) scale(1)',
          transition: settings.reducedMotion
            ? 'none'
            : 'transform 0.34s cubic-bezier(0.34, 1.35, 0.64, 1), opacity 0.28s ease',
          opacity: navHidden ? 0 : 1,
          bottom: 'max(10px, env(safe-area-inset-bottom, 10px))',
        }}
        className="lg:hidden fixed inset-x-3 md:inset-x-auto md:left-1/2 md:-translate-x-1/2 md:w-[460px] z-40"
        aria-label="Mobile navigation"
      >
        <lg-panel
          radius="capsule"
          tone={settings.theme === 'light' ? 'light' : 'dark'}
          blur={1.2}
          refraction={26}
          bezel={0.58}
          chroma={0.18}
          specular={0.82}
          backdrop="none"
          className="w-full rounded-full lg-optical-panel"
        >
          <div className="grid grid-cols-5 gap-0.5 p-1">
            {MOBILE_PRIMARY_TABS.map((id) => {
              const item = NAV_ITEMS.find((n) => n.id === id)!;
              const Icon = item.icon;
              const isActive = active === id && !modulesSheetOpen;
              const shortLabel = getNavLabel(id, settings.language, 'mobile');
              return (
                <motion.button
                  key={id}
                  type="button"
                  whileTap={settings.reducedMotion ? undefined : { scale: 0.92 }}
                  onClick={() => {
                    onSelect(id);
                    onSetModulesSheetOpen(false);
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative min-h-[44px] flex flex-col items-center justify-center rounded-full text-[10.5px] font-medium transition-colors cursor-pointer ${
                    isActive ? 'text-[var(--text-primary)] font-bold' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="mobile-tab-liquid-pill"
                      transition={
                        settings.reducedMotion
                          ? { duration: 0.01 }
                          : { type: 'spring', stiffness: 460, damping: 32 }
                      }
                      className="absolute inset-0.5 rounded-full glass-active-pill -z-10"
                      aria-hidden="true"
                    />
                  )}
                  <motion.span
                    animate={
                      settings.reducedMotion
                        ? undefined
                        : { scale: isActive ? 1.08 : 1, y: isActive ? -0.5 : 0 }
                    }
                    transition={{ type: 'spring', stiffness: 480, damping: 28 }}
                    className="inline-flex"
                  >
                    <Icon className={`w-[18px] h-[18px] mb-0.5 ${isActive ? 'text-[var(--accent)]' : ''}`} />
                  </motion.span>
                  <span className="truncate max-w-full px-1">{shortLabel}</span>
                </motion.button>
              );
            })}

            {/* 5th Tab: More Modules Sheet Trigger */}
            <motion.button
              type="button"
              whileTap={settings.reducedMotion ? undefined : { scale: 0.92 }}
              onClick={() => onSetModulesSheetOpen(!modulesSheetOpen)}
              aria-expanded={modulesSheetOpen}
              aria-label="Open More modules menu"
              className={`relative min-h-[44px] flex flex-col items-center justify-center rounded-full text-[10.5px] font-medium transition-colors cursor-pointer ${
                modulesSheetOpen || isSecondaryActive
                  ? 'text-[var(--text-primary)] font-bold'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {(modulesSheetOpen || isSecondaryActive) && (
                <motion.span
                  layoutId="mobile-tab-liquid-pill"
                  transition={
                    settings.reducedMotion
                      ? { duration: 0.01 }
                      : { type: 'spring', stiffness: 460, damping: 32 }
                  }
                  className="absolute inset-0.5 rounded-full glass-active-pill -z-10"
                  aria-hidden="true"
                />
              )}
              <LayoutGrid
                className={`w-[18px] h-[18px] mb-0.5 ${
                  modulesSheetOpen || isSecondaryActive ? 'text-[var(--accent)]' : ''
                }`}
              />
              <span className="truncate max-w-full px-1">
                {isSecondaryActive ? getNavLabel(active, settings.language, 'mobile') : t(settings.language, 'more')}
              </span>
            </motion.button>
          </div>
        </lg-panel>
      </nav>
      {drawerPortal}
    </>
  );
};
