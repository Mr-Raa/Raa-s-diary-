import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlarmClock,
  AlertTriangle,
  ArrowRight,
  Brain,
  Calendar as CalendarIcon,
  CheckCircle2,
  Circle,
  Droplets,
  Flame,
  Mic,
  NotebookPen,
  PenTool,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Target,
  Timer,
  Upload,
} from 'lucide-react';
import type { BootstrapData } from '../api/client';
import { api } from '../api/client';
import type { AiDailyPlan, AiScheduleBlock, NavModule, Task } from '../types';
import {
  buildTimelineForDay,
  detectScheduleConflicts,
  formatDateReadable,
  formatTimeDisplay,
} from '../utils/dateLogic';
import { formatMinutesCountdown, getNextUpcomingAlarm } from '../utils/alarmLogic';
import { loadHandwritingGlyphMap } from '../utils/handwritingEngine';
import { computeMasterBrainReport } from '../utils/masterBrainLogic';
import { IOS_TAP_SCALE } from '../utils/motionPresets';
import { computeWaterMetrics, formatWaterAmount } from '../utils/waterLogic';
import { getGreetingText, t } from '../utils/i18n';
import { DailyAffirmationCard } from './DailyAffirmationCard';
import { DailyReportModal } from './DailyReportModal';
import { GlassModal } from './GlassModal';
import { LiquidGlassSegmented, LiquidGlassSwitch, RefractivePanel } from './LiquidGlass';
import { MasterBrainModal } from './MasterBrainModal';
import { SmartScheduleModal } from './SmartScheduleModal';
import { WeeklyReviewModal } from './WeeklyReviewModal';
import { MonthlyReviewModal } from './MonthlyReviewModal';

interface DashboardViewProps {
  data: BootstrapData;
  onRefresh: () => Promise<void>;
  onNavigate: (m: NavModule) => void;
  onOpenWaterSheet: () => void;
  onOpenWaterTracker: () => void;
  onOpenModulesMenu?: () => void;
  onQuickAddTask: () => void;
  onQuickAddRoutine: () => void;
  onQuickAddGoal: () => void;
  onEditTask: (t: Task) => void;
  onOpenHandwritingUpload?: () => void;
}

/**
 * Semi-circular Apple-style Optical Hydration Arc Gauge.
 */
const HydrationArcGauge: React.FC<{
  percent: number;
  totalMl: number;
  goalMl: number;
}> = ({ percent, totalMl, goalMl }) => {
  const clamped = Math.min(100, Math.max(0, percent));
  const pathLength = 141.37; // pi * 45
  const dashOffset = pathLength - (clamped / 100) * pathLength;
  const totalL =
    totalMl % 100 === 0 ? (totalMl / 1000).toFixed(1) : (totalMl / 1000).toFixed(2);
  const goalL = (goalMl / 1000).toFixed(1);

  return (
    <div className="relative flex flex-col items-center justify-center pt-1">
      <svg viewBox="0 0 120 70" className="w-36 h-20 overflow-visible" aria-hidden="true">
        <path
          d="M 15 60 A 45 45 0 0 1 105 60"
          fill="none"
          stroke="currentColor"
          className="text-slate-900/10 dark:text-white/10"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d="M 15 60 A 45 45 0 0 1 105 60"
          fill="none"
          stroke="url(#raaHydrationGrad)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={pathLength}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 500ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
        <defs>
          <linearGradient id="raaHydrationGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="var(--accent, #0a84ff)" />
          </linearGradient>
        </defs>
      </svg>
      <div className="-mt-3 text-center">
        <div className="text-base sm:text-lg font-bold tracking-tight font-mono-num text-[var(--text-primary)]">
          {totalL} / {goalL} L
        </div>
        <div className="text-[10.5px] font-medium text-[var(--text-secondary)]">
          {clamped}% hydrated today
        </div>
      </div>
    </div>
  );
};

/**
 * Calm harmonic icy-blue soundwave visual for Voice & AURAA Companion card.
 */
const HarmonicVoiceWave: React.FC = () => {
  const bars = [14, 24, 38, 22, 48, 64, 36, 52, 72, 40, 56, 32, 44, 22, 14];
  return (
    <svg
      viewBox="0 0 240 60"
      className="w-full h-12 select-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="raaWaveGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="var(--accent, #0a84ff)" stopOpacity="0.2" />
          <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.92" />
          <stop offset="100%" stopColor="var(--accent, #0a84ff)" stopOpacity="0.2" />
        </linearGradient>
      </defs>
      <line
        x1="8"
        y1="30"
        x2="232"
        y2="30"
        stroke="url(#raaWaveGrad)"
        strokeWidth="1.2"
        strokeOpacity="0.45"
      />
      {bars.map((h, i) => {
        const x = 32 + i * 12;
        const half = h * 0.36;
        return (
          <line
            key={i}
            x1={x}
            y1={30 - half}
            x2={x}
            y2={30 + half}
            stroke="url(#raaWaveGrad)"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        );
      })}
    </svg>
  );
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  data,
  onRefresh,
  onNavigate,
  onOpenWaterSheet,
  onOpenWaterTracker,
  onQuickAddTask,
  onQuickAddRoutine,
  onQuickAddGoal,
  onEditTask,
  onOpenHandwritingUpload,
}) => {
  const { dayContext, settings, user, goals, studySessions, workSessions, today } = data;
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const [masterBrainOpen, setMasterBrainOpen] = useState(false);
  const [affirmationModalOpen, setAffirmationModalOpen] = useState(false);
  const [dailyReportOpen, setDailyReportOpen] = useState(false);
  const [weeklyReviewOpen, setWeeklyReviewOpen] = useState(false);
  const [monthlyReviewOpen, setMonthlyReviewOpen] = useState(false);
  const [smartScheduleOpen, setSmartScheduleOpen] = useState(false);
  const [desktopToolsOpen, setDesktopToolsOpen] = useState(false);
  const [quickHydrating, setQuickHydrating] = useState(false);
  const [aiInsight, setAiInsight] = useState<string>('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [savedGlyphCount, setSavedGlyphCount] = useState(0);

  // AI Daily Planner Modal state
  const [plannerOpen, setPlannerOpen] = useState(false);
  const [plannerLoading, setPlannerLoading] = useState(false);
  const [plannerError, setPlannerError] = useState('');
  const [dailyPlan, setDailyPlan] = useState<AiDailyPlan | null>(null);
  const [savedBlocks, setSavedBlocks] = useState<Record<number, boolean>>({});
  const [savingBlockIdx, setSavingBlockIdx] = useState<number | null>(null);

  useEffect(() => {
    loadHandwritingGlyphMap()
      .then((m) => setSavedGlyphCount(Object.keys(m).length))
      .catch(() => {});
  }, []);

  const completedTasks = dayContext.tasks.filter((t) => t.status === 'Completed').length;
  const pendingTasks = dayContext.tasks.filter(
    (t) => t.status !== 'Completed' && t.status !== 'Cancelled' && t.status !== 'Skipped'
  ).length;
  const completedRoutines = dayContext.routines.filter(
    (r) => r.occurrenceStatus === 'completed'
  ).length;
  const habitsDone = dayContext.habits.filter((h) =>
    h.entries?.some((e) => e.date === today && e.completed)
  ).length;
  const focusMinutesToday = dayContext.focusSessions.reduce((s, f) => s + f.actualMinutes, 0);
  const studyMinutesToday = studySessions
    .filter((s) => s.date === today)
    .reduce((s, x) => s + x.durationMinutes, 0);
  const workMinutesToday = workSessions
    .filter((w) => w.date === today)
    .reduce((s, x) => s + x.durationMinutes, 0);

  const waterMetrics = useMemo(
    () =>
      computeWaterMetrics(
        data.waterIntake.totalMl ?? data.waterIntake.glasses * 250,
        data.waterIntake.goalMl ?? data.waterIntake.targetGlasses * 250
      ),
    [data.waterIntake]
  );

  const timeline = useMemo(
    () => buildTimelineForDay(dayContext.routines, dayContext.tasks, dayContext.events),
    [dayContext.routines, dayContext.tasks, dayContext.events]
  );

  const [agendaFilter, setAgendaFilter] = useState<'all' | 'open' | 'done'>('open');

  const schedulePreview = useMemo(() => {
    const filtered = timeline.filter((item) => {
      const done = item.status === 'completed' || item.status === 'Completed';
      if (agendaFilter === 'done') return done;
      if (agendaFilter === 'open') return !done;
      return true;
    });
    return (filtered.length > 0 || agendaFilter !== 'open' ? filtered : timeline).slice(0, 6);
  }, [timeline, agendaFilter]);

  const conflicts = useMemo(
    () =>
      detectScheduleConflicts([
        ...dayContext.routines.map((r) => ({
          title: r.title,
          startTime: r.startTime,
          endTime: r.endTime,
        })),
        ...dayContext.events.map((e) => ({
          title: e.title,
          startTime: e.startTime,
          endTime: e.endTime,
        })),
      ]),
    [dayContext.routines, dayContext.events]
  );

  const activeGoals = useMemo(() => goals.filter((g) => g.status === 'Active').slice(0, 3), [goals]);
  const upcomingEvents = useMemo(
    () => data.events.filter((e) => e.date >= today).slice(0, 3),
    [data.events, today]
  );

  const nowHHmm = useMemo(
    () =>
      new Intl.DateTimeFormat('en-GB', {
        timeZone: settings.timezone || 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(new Date()),
    [settings.timezone]
  );

  const nextAlarm = useMemo(
    () => getNextUpcomingAlarm(data.alarms, nowHHmm, new Date().getDay()),
    [data.alarms, nowHHmm]
  );

  const masterBrainReport = useMemo(
    () =>
      computeMasterBrainReport({
        today,
        currentHHmm: nowHHmm,
        dayContext,
        waterIntake: data.waterIntake,
        dailyFocusGoalMinutes: settings.dailyFocusGoalMinutes,
        goals,
        alarms: data.alarms,
      }),
    [today, nowHHmm, dayContext, data.waterIntake, settings.dailyFocusGoalMinutes, goals, data.alarms]
  );

  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: settings.timezone || 'Asia/Kolkata',
      hour: '2-digit',
      hour12: false,
    }).format(new Date())
  );
  const greeting = getGreetingText(hour, user.name, settings.language);

  const journalSnippet =
    dayContext.journal?.reflection?.trim() ||
    'Speak into your Voice Diary or jot your reflection in your own handwriting style.';

  const handleToggleTimelineItem = async (
    item: ReturnType<typeof buildTimelineForDay>[number]
  ) => {
    if (item.kind === 'routine') {
      const next = item.status === 'completed' ? 'pending' : 'completed';
      await api.post(`/api/routines/${item.id}/occurrence`, { date: today, status: next });
      await onRefresh();
    } else if (item.kind === 'task') {
      const task = dayContext.tasks.find((t) => t.id === item.id);
      if (!task) return;
      const nextStatus = task.status === 'Completed' ? 'Not Started' : 'Completed';
      await api.put(`/api/tasks/${task.id}`, { ...task, status: nextStatus });
      await onRefresh();
    }
  };

  const handleOpenAiDailyPlanner = async () => {
    setPlannerOpen(true);
    setPlannerLoading(true);
    setPlannerError('');
    setSavedBlocks({});
    try {
      const res = await api.post<AiDailyPlan>('/api/ai/daily-planner');
      setDailyPlan(res);
    } catch (err) {
      setPlannerError(err instanceof Error ? err.message : 'Unable to generate AI daily plan.');
    } finally {
      setPlannerLoading(false);
    }
  };

  const handleSavePlannerBlock = async (block: AiScheduleBlock, idx: number) => {
    setSavingBlockIdx(idx);
    try {
      const action =
        block.actionType === 'create_routine'
          ? {
              type: 'create_routine',
              payload: {
                title: block.title,
                startTime: block.time,
                endTime: block.endTime,
                date: today,
                category: block.category,
                priority: block.priority,
                recurrence: 'none',
                description: block.reason,
              },
            }
          : {
              type: 'create_task',
              payload: {
                title: block.title,
                dueDate: today,
                dueTime: block.time,
                category: block.category,
                priority: block.priority,
                description: block.reason,
              },
            };
      await api.post('/api/ai/apply-action', { action });
      setSavedBlocks((prev) => ({ ...prev, [idx]: true }));
      await onRefresh();
    } catch (err) {
      setPlannerError(err instanceof Error ? err.message : 'Could not save scheduled block.');
    } finally {
      setSavingBlockIdx(null);
    }
  };

  const handleFetchAiInsight = async () => {
    setAiLoading(true);
    setAiError('');
    try {
      const res = await api.get<{ insight: string }>('/api/ai/quick-insight');
      setAiInsight(res.insight);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate insight');
    } finally {
      setAiLoading(false);
    }
  };

  const DEFAULT_HOME_WIDGETS = [
    ['progressRing', 'Hydration Gauge & Momentum'],
    ['timeline', 'Today Agenda List'],
    ['aiInsights', 'Voice Companion & AURAA'],
    ['goals', 'Goals & Habits Pulse'],
    ['upcomingEvents', 'Upcoming Calendar Events'],
  ] as const;

  const widgetLabels: Record<string, string> = {
    progressRing: 'Hydration Gauge & Momentum',
    timeline: 'Today Agenda List',
    aiInsights: 'Voice Companion & AURAA',
    goals: 'Goals & Habits Pulse',
    upcomingEvents: 'Upcoming Calendar Events',
  };

  const orderedHomeWidgetKeys = useMemo(() => {
    const base = DEFAULT_HOME_WIDGETS.map(([k]) => k) as string[];
    const saved = Array.isArray(settings.widgetOrder) ? settings.widgetOrder : [];
    const valid = saved.filter((k) => base.includes(k));
    const missing = base.filter((k) => !valid.includes(k));
    return [...valid, ...missing] as Array<'progressRing' | 'timeline' | 'aiInsights' | 'goals' | 'upcomingEvents'>;
  }, [settings.widgetOrder]);

  const moveWidgetOrder = async (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= orderedHomeWidgetKeys.length) return;
    const next = [...orderedHomeWidgetKeys];
    [next[idx], next[nextIdx]] = [next[nextIdx], next[idx]];
    await api.put('/api/settings', { widgetOrder: next });
    await onRefresh();
  };

  const resetWidgetOrder = async () => {
    await api.put('/api/settings', {
      widgetOrder: DEFAULT_HOME_WIDGETS.map(([k]) => k),
      dashboardWidgets: {
        ...settings.dashboardWidgets,
        progressRing: true,
        timeline: true,
        aiInsights: true,
        goals: true,
        upcomingEvents: true,
      },
    });
    await onRefresh();
  };

  const toggleWidget = async (key: keyof typeof settings.dashboardWidgets) => {
    await api.put('/api/settings', {
      dashboardWidgets: {
        ...settings.dashboardWidgets,
        [key]: !settings.dashboardWidgets[key],
      },
    });
    await onRefresh();
  };

  const handleQuickHydrate250 = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (quickHydrating) return;
    setQuickHydrating(true);
    try {
      await api.post('/api/water', { date: today, amountMl: 250 });
      await onRefresh();
    } finally {
      setQuickHydrating(false);
    }
  };

  const ringRadius = 46;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCirc - (Math.min(100, dayContext.productivityScore) / 100) * ringCirc;

  const mobileRingR = 23;
  const mobileRingCirc = 2 * Math.PI * mobileRingR;
  const mobileRingOffset =
    mobileRingCirc - (Math.min(100, dayContext.productivityScore) / 100) * mobileRingCirc;

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* ================================================================
          MOBILE SINGLE-SCREEN OS DASHBOARD (< 768px)
         ================================================================ */}
      <div className="md:hidden flex flex-col gap-3 pb-3">
        {/* 1. Editorial Calligraphy Hero Header + Optical Readiness Capsule */}
        <section className="px-1 pt-1 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                {formatDateReadable(today, settings.dateFormat)}
              </span>
              <RefractivePanel radius="capsule" blur={1} refraction={18}>
                <button
                  type="button"
                  onClick={() => setMasterBrainOpen(true)}
                  aria-label={`Open Master Brain (${masterBrainReport.readinessScore}% readiness)`}
                  className="px-2.5 py-0.5 text-[10.5px] font-bold text-[var(--accent)] flex items-center gap-1 cursor-pointer"
                >
                  <Brain className="w-3 h-3" />
                  <span className="font-mono-num">Brain {masterBrainReport.readinessScore}%</span>
                </button>
              </RefractivePanel>
            </div>
            <h1 className="handwritten-script text-[22px] sm:text-[26px] font-bold leading-tight text-[var(--text-primary)]">
              {greeting}
            </h1>
          </div>

          <motion.button
            type="button"
            whileTap={IOS_TAP_SCALE}
            onClick={() => setBreakdownOpen(true)}
            aria-label={`Open momentum breakdown (${dayContext.productivityScore}%)`}
            className="relative w-14 h-14 shrink-0 cursor-pointer flex items-center justify-center rounded-full"
          >
            <svg width="56" height="56" viewBox="0 0 56 56" className="-rotate-90" aria-hidden="true">
              <circle
                cx="28"
                cy="28"
                r={mobileRingR}
                fill="none"
                stroke="currentColor"
                className="text-slate-900/10 dark:text-white/10"
                strokeWidth="4.5"
              />
              <circle
                cx="28"
                cy="28"
                r={mobileRingR}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={mobileRingCirc}
                strokeDashoffset={mobileRingOffset}
              />
            </svg>
            <span className="absolute font-mono-num text-[12px] font-bold text-[var(--text-primary)]">
              {dayContext.productivityScore}%
            </span>
          </motion.button>
        </section>

        {/* 2. Hydration Arc Gauge Card + Tasks/Focus Pair */}
        <section className="grid grid-cols-2 gap-2.5">
          <div
            role="button"
            tabIndex={0}
            onClick={onOpenWaterTracker}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onOpenWaterTracker();
              }
            }}
            className="glass-bento p-3.5 text-left flex flex-col justify-between gap-2 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--accent)]">
                <Droplets className="w-3.5 h-3.5" />
                <span>{t(settings.language, 'hydration')}</span>
              </span>
              <button
                type="button"
                onClick={handleQuickHydrate250}
                disabled={quickHydrating}
                aria-label="Add 250 milliliters water"
                className="px-2 py-0.5 rounded-full bg-[var(--accent)] text-white text-[10px] font-bold shadow-xs cursor-pointer disabled:opacity-50"
              >
                +250ml
              </button>
            </div>
            <HydrationArcGauge
              percent={waterMetrics.percent}
              totalMl={waterMetrics.totalMl}
              goalMl={waterMetrics.goalMl}
            />
          </div>

          <div className="grid grid-rows-2 gap-2.5">
            <motion.button
              type="button"
              whileTap={IOS_TAP_SCALE}
              onClick={() => onNavigate('tasks')}
              className="glass-bento p-3 text-left flex items-center justify-between gap-2 cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[var(--text-secondary)]">Tasks</div>
                <div className="text-lg font-bold font-mono-num text-[var(--text-primary)]">
                  {completedTasks}/{dayContext.tasks.length}
                </div>
              </div>
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
            </motion.button>

            <motion.button
              type="button"
              whileTap={IOS_TAP_SCALE}
              onClick={() => onNavigate('focus')}
              className="glass-bento p-3 text-left flex items-center justify-between gap-2 cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[var(--text-secondary)]">Focus</div>
                <div className="text-lg font-bold font-mono-num text-[var(--text-primary)]">
                  {focusMinutesToday}m
                </div>
              </div>
              <Timer className="w-5 h-5 text-[var(--accent)] shrink-0" />
            </motion.button>
          </div>
        </section>

        {/* 3. Realistic Ruled Voice-Handwriting Diary Card */}
        <section className="paper-cream rounded-2xl border border-amber-900/15 shadow-sm p-4 pl-9 relative overflow-hidden text-left">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-900/60 flex items-center gap-1">
              <PenTool className="w-3 h-3" />
              <span>Voice Diary • {savedGlyphCount > 0 ? `${savedGlyphCount} own letters` : 'Ready'}</span>
            </span>
            <div className="flex items-center gap-1.5">
              {onOpenHandwritingUpload && (
                <button
                  type="button"
                  onClick={onOpenHandwritingUpload}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-900/10 text-blue-900 border border-blue-900/20 text-[10px] font-semibold cursor-pointer"
                >
                  <Upload className="w-3 h-3" /> Upload Handwriting
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('notes')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900 text-white text-[10px] font-semibold shadow-xs cursor-pointer"
              >
                <Mic className="w-3 h-3" /> Speak
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('notes')}
            className="block w-full text-left cursor-pointer"
          >
            <p className="handwritten-script text-[16px] leading-relaxed text-slate-800 line-clamp-3">
              {journalSnippet}
            </p>
          </button>
        </section>

        {/* 4. Today's Agenda Preview */}
        <section className="glass-bento p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Today&apos;s Agenda
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('routine')}
              className="text-[11px] font-semibold text-[var(--accent)] inline-flex items-center gap-0.5 cursor-pointer"
            >
              <span>All ({timeline.length})</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {schedulePreview.length === 0 ? (
            <div className="py-3 text-center text-xs text-[var(--text-secondary)]">
              Schedule is clear today — tap + Task or AI Plan to organize.
            </div>
          ) : (
            <div className="divide-y divide-[var(--glass-border-subtle)]">
              {schedulePreview.slice(0, 3).map((item) => {
                const isDone = item.status === 'completed' || item.status === 'Completed';
                return (
                  <div
                    key={`${item.kind}-${item.id}`}
                    className="py-2 first:pt-0 last:pb-0 flex items-center gap-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleTimelineItem(item)}
                      disabled={item.kind === 'event'}
                      aria-label={isDone ? 'Mark incomplete' : 'Mark complete'}
                      className="shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {isDone ? (
                        <CheckCircle2 className="w-4 h-4 text-[var(--success)]" />
                      ) : (
                        <Circle className="w-4 h-4 text-[var(--text-secondary)]" />
                      )}
                    </button>
                    <span className="font-mono-num text-[11px] font-semibold text-[var(--accent)] shrink-0">
                      {formatTimeDisplay(item.time, settings.timeFormat)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (item.kind === 'task') {
                          const found = dayContext.tasks.find((t) => t.id === item.id);
                          if (found) onEditTask(found);
                        } else {
                          onNavigate(item.kind === 'routine' ? 'routine' : 'calendar');
                        }
                      }}
                      className={`flex-1 min-w-0 text-left text-[13px] font-medium truncate cursor-pointer ${
                        isDone ? 'line-through opacity-55' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {item.title}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 5. Compact Action Row + AI Tools */}
        <section className="grid grid-cols-4 gap-2">
          <button
            type="button"
            onClick={onQuickAddTask}
            className="glass-bento py-2.5 px-1 flex flex-col items-center gap-1 text-[11px] font-semibold text-[var(--text-primary)] cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[var(--accent)]" />
            <span>{t(settings.language, 'task')}</span>
          </button>
          <button
            type="button"
            onClick={onOpenWaterSheet}
            className="glass-bento py-2.5 px-1 flex flex-col items-center gap-1 text-[11px] font-semibold text-[var(--text-primary)] cursor-pointer"
          >
            <Droplets className="w-4 h-4 text-sky-500" />
            <span>{t(settings.language, 'water')}</span>
          </button>
          <button
            type="button"
            onClick={() => handleOpenAiDailyPlanner()}
            className="glass-bento py-2.5 px-1 flex flex-col items-center gap-1 text-[11px] font-semibold text-[var(--text-primary)] cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-indigo-500 dark:text-indigo-300" />
            <span>{t(settings.language, 'aiPlan')}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('ai')}
            className="glass-bento py-2.5 px-1 flex flex-col items-center gap-1 text-[11px] font-semibold text-[var(--text-primary)] cursor-pointer"
          >
            <Mic className="w-4 h-4 text-emerald-500" />
            <span>AURAA</span>
          </button>
        </section>

        <button
          type="button"
          onClick={() => setAffirmationModalOpen(true)}
          className="glass-bento px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
            <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
              {t(settings.language, 'dailyAffirmation')}
            </span>
          </div>
          <ArrowRight className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
        </button>
      </div>

      {/* ================================================================
          DESKTOP / TABLET SWISS WORKSPACE (>= 768px)
         ================================================================ */}
      <div className="hidden md:flex flex-col gap-6 pb-8">
        {/* 1. Calm Swiss Hero Header */}
        <section className="flex flex-wrap items-end justify-between gap-4 pt-1">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
              <span>{formatDateReadable(today, settings.dateFormat)}</span>
              <span>•</span>
              <span>{pendingTasks} open tasks</span>
              {nextAlarm && (
                <>
                  <span>•</span>
                  <button
                    type="button"
                    onClick={() => onNavigate('alarms')}
                    className="inline-flex items-center gap-1 text-[var(--accent)] font-semibold hover:underline cursor-pointer"
                  >
                    <AlarmClock className="w-3.5 h-3.5" />
                    <span>
                      {nextAlarm.alarm.title} {formatMinutesCountdown(nextAlarm.minutesUntil)}
                    </span>
                  </button>
                </>
              )}
            </div>
            <h1 className="text-3xl lg:text-[34px] font-bold tracking-tight text-[var(--text-primary)]">
              {greeting}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <RefractivePanel radius="capsule" blur={2} refraction={20}>
              <button
                type="button"
                onClick={() => setMasterBrainOpen(true)}
                className="px-4 py-2 text-xs font-bold flex items-center gap-2 text-[var(--text-primary)] cursor-pointer"
              >
                <Brain className="w-4 h-4 text-[var(--accent)]" />
                <span>{t(settings.language, 'masterBrain')}</span>
                <span className="font-mono-num px-1.5 py-0.5 rounded-full bg-[var(--accent)]/15 text-[var(--accent)]">
                  {masterBrainReport.readinessScore}%
                </span>
              </button>
            </RefractivePanel>

            <button
              type="button"
              onClick={handleOpenAiDailyPlanner}
              className="glass-button-primary px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 text-white cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Plan My Day</span>
            </button>

            <button
              type="button"
              onClick={onQuickAddTask}
              className="glass-button px-3.5 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 text-[var(--text-primary)] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>New Task</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setDesktopToolsOpen((v) => !v)}
                aria-label="Reports, Schedule, and Customize"
                className="glass-button px-3 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>More</span>
              </button>

              {desktopToolsOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setDesktopToolsOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 mt-2 w-48 glass-modal p-1.5 rounded-2xl shadow-2xl border border-[var(--glass-border)] z-40 space-y-1 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setDesktopToolsOpen(false);
                        setDailyReportOpen(true);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 font-medium text-[var(--text-primary)] cursor-pointer"
                    >
                      Daily Report Card
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDesktopToolsOpen(false);
                        setWeeklyReviewOpen(true);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 font-medium text-[var(--text-primary)] cursor-pointer"
                    >
                      Weekly Review
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDesktopToolsOpen(false);
                        setMonthlyReviewOpen(true);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 font-medium text-[var(--text-primary)] cursor-pointer"
                    >
                      Monthly Review
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDesktopToolsOpen(false);
                        setSmartScheduleOpen(true);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 font-medium text-[var(--text-primary)] cursor-pointer"
                    >
                      Smart Schedule Optimizer
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDesktopToolsOpen(false);
                        setCustomizeOpen(true);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 font-medium text-[var(--accent)] cursor-pointer"
                    >
                      Customize Home Widgets
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>

        {/* 2. Flagship Asymmetric Two-Column Swiss Workspace */}
        <div className="grid grid-cols-12 gap-5 items-start">
          {/* LEFT COLUMN (7 cols): Hydration Gauge, Momentum, TODAY Agenda, Ruled Diary Paper */}
          <div className="col-span-12 lg:col-span-7 flex flex-col gap-5">
            {settings.dashboardWidgets.progressRing && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Optical Hydration Gauge Card */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={onOpenWaterTracker}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenWaterTracker();
                    }
                  }}
                  className="glass-bento p-5 flex flex-col justify-between gap-3 cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
                      <Droplets className="w-3.5 h-3.5 text-[var(--accent)]" />
                      <span>Hydration</span>
                    </span>
                    <button
                      type="button"
                      onClick={handleQuickHydrate250}
                      disabled={quickHydrating}
                      className="px-2.5 py-1 rounded-full bg-[var(--accent)] text-white text-[11px] font-semibold shadow-xs cursor-pointer disabled:opacity-50"
                    >
                      +250 ml
                    </button>
                  </div>

                  <HydrationArcGauge
                    percent={waterMetrics.percent}
                    totalMl={waterMetrics.totalMl}
                    goalMl={waterMetrics.goalMl}
                  />

                  <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] pt-1 border-t border-[var(--glass-border-subtle)]">
                    <span>{waterMetrics.glassesEquivalent} glasses</span>
                    <span>
                      {waterMetrics.goalReached
                        ? 'Daily goal reached'
                        : `${formatWaterAmount(waterMetrics.remainingMl)} left`}
                    </span>
                  </div>
                </div>

                {/* Daily Momentum Ring + Quick Stats */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setBreakdownOpen(true)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setBreakdownOpen(true);
                    }
                  }}
                  className="glass-bento p-5 flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="space-y-2.5 min-w-0">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
                      <Flame className="w-3.5 h-3.5 text-amber-500" />
                      <span>Daily Momentum</span>
                    </div>
                    <div className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-[var(--text-secondary)]">Tasks</span>
                        <span className="font-mono-num font-bold text-[var(--text-primary)]">
                          {completedTasks}/{dayContext.tasks.length}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-[var(--text-secondary)]">Routines</span>
                        <span className="font-mono-num font-bold text-[var(--text-primary)]">
                          {completedRoutines}/{dayContext.routines.length}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-[var(--text-secondary)]">Focus / Study</span>
                        <span className="font-mono-num font-bold text-[var(--text-primary)]">
                          {focusMinutesToday + studyMinutesToday + workMinutesToday}m
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
                    <svg width="96" height="96" viewBox="0 0 112 112" className="-rotate-90" aria-hidden="true">
                      <circle
                        cx="56"
                        cy="56"
                        r={ringRadius}
                        fill="none"
                        stroke="currentColor"
                        className="text-slate-900/10 dark:text-white/10"
                        strokeWidth="9"
                      />
                      <circle
                        cx="56"
                        cy="56"
                        r={ringRadius}
                        fill="none"
                        stroke="var(--accent)"
                        strokeWidth="9"
                        strokeLinecap="round"
                        strokeDasharray={ringCirc}
                        strokeDashoffset={ringOffset}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-xl font-bold font-mono-num text-[var(--text-primary)]">
                        {dayContext.productivityScore}%
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TODAY Card (Swiss Clean Interactive Checklist) */}
            {settings.dashboardWidgets.timeline && (
              <section className="glass-bento p-5 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                      Today
                    </span>
                    {conflicts.length > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-300 inline-flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> {conflicts.length} overlap
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <LiquidGlassSegmented
                      value={agendaFilter}
                      onChange={(val) => setAgendaFilter(val as 'all' | 'open' | 'done')}
                      label="Filter Today items"
                      options={[
                        { value: 'open', label: 'Open' },
                        { value: 'all', label: 'All' },
                        { value: 'done', label: 'Done' },
                      ]}
                    />
                    <button
                      type="button"
                      onClick={onQuickAddRoutine}
                      className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      + Routine
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('routine')}
                      className="text-xs font-semibold text-[var(--accent)] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>Timeline</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {timeline.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[var(--text-secondary)]">
                    Nothing scheduled yet. Add a task, routine block, or run AI Plan My Day.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--glass-border-subtle)]">
                    {schedulePreview.map((item) => {
                      const isDone = item.status === 'completed' || item.status === 'Completed';
                      return (
                        <div
                          key={`${item.kind}-${item.id}`}
                          className="py-2.5 first:pt-0 last:pb-0 flex items-center gap-3"
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleTimelineItem(item)}
                            disabled={item.kind === 'event'}
                            aria-label={isDone ? 'Mark incomplete' : 'Mark complete'}
                            className="shrink-0 cursor-pointer disabled:opacity-45"
                          >
                            {isDone ? (
                              <CheckCircle2 className="w-4 h-4 text-[var(--success)]" />
                            ) : (
                              <Circle className="w-4 h-4 text-[var(--text-secondary)]" />
                            )}
                          </button>

                          <span className="font-mono-num text-xs font-semibold text-[var(--accent)] w-16 shrink-0">
                            {formatTimeDisplay(item.time, settings.timeFormat)}
                          </span>

                          <button
                            type="button"
                            onClick={() => {
                              if (item.kind === 'task') {
                                const t = dayContext.tasks.find((x) => x.id === item.id);
                                if (t) onEditTask(t);
                              } else {
                                onNavigate(item.kind === 'routine' ? 'routine' : 'calendar');
                              }
                            }}
                            className={`flex-1 min-w-0 text-left text-sm font-medium truncate cursor-pointer hover:text-[var(--accent)] transition-colors ${
                              isDone ? 'line-through opacity-50' : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {item.title}
                          </button>

                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--surface-elevated)] text-[var(--text-secondary)] shrink-0">
                            {item.kind === 'routine' ? 'Routine' : item.kind === 'event' ? 'Event' : item.category}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* JOURNAL Ruled Ivory Paper Card (Mirrors Concept Showcase!) */}
            <section className="paper-cream rounded-2xl border border-amber-900/15 shadow-sm p-5 pl-11 transition-transform hover:-translate-y-0.5 text-left">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-950/65">
                    Journal • Own Handwriting Studio
                  </span>
                  {savedGlyphCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600/15 text-emerald-800">
                      {savedGlyphCount} glyphs active
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {onOpenHandwritingUpload && (
                    <button
                      type="button"
                      onClick={onOpenHandwritingUpload}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-900 text-white text-[11px] font-semibold cursor-pointer shadow-xs"
                    >
                      <Upload className="w-3 h-3" /> Upload My Handwriting
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onNavigate('notes')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-900 hover:underline cursor-pointer"
                  >
                    <NotebookPen className="w-3.5 h-3.5" /> Open Voice Paper →
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('notes')}
                className="block w-full text-left cursor-pointer"
              >
                <p className="handwritten-script text-lg leading-relaxed text-slate-800 line-clamp-3">
                  {journalSnippet}
                </p>
              </button>
            </section>
          </div>

          {/* RIGHT COLUMN (5 cols): Ordered Secondary Widgets + Affirmation */}
          <div className="col-span-12 lg:col-span-5 flex flex-col gap-5">
            {orderedHomeWidgetKeys
              .filter((k) => k === 'aiInsights' || k === 'goals' || k === 'upcomingEvents')
              .map((widgetKey) => {
                if (widgetKey === 'aiInsights' && settings.dashboardWidgets.aiInsights) {
                  return (
                    <section key="aiInsights" className="glass-bento p-5 space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Sparkles className="w-4 h-4 text-[var(--accent)]" />
                          <h2 className="text-sm font-bold text-[var(--text-primary)]">
                            Voice Companion • AURAA
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate('ai')}
                          className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          Open Chat →
                        </button>
                      </div>

                      <div className="py-1 px-2 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)] text-center space-y-1.5">
                        <HarmonicVoiceWave />
                        <p className="text-xs font-medium text-[var(--text-secondary)] pb-1">
                          {aiInsight || masterBrainReport.gujaratiSummary || 'How can I organize your day?'}
                        </p>
                      </div>

                      {aiError && <div className="text-xs text-[var(--danger)]">{aiError}</div>}

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onNavigate('ai')}
                          className="glass-button-primary flex-1 py-2 px-3 rounded-xl text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Mic className="w-3.5 h-3.5" />
                          <span>Talk to AURAA</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleFetchAiInsight}
                          disabled={aiLoading}
                          className="glass-button px-3 py-2 rounded-xl text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${aiLoading ? 'animate-spin' : ''}`} />
                          <span>Insight</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setWeeklyReviewOpen(true)}
                          className="glass-button px-3 py-2 rounded-xl text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          Review
                        </button>
                      </div>
                    </section>
                  );
                }
                if (widgetKey === 'goals' && settings.dashboardWidgets.goals) {
                  return (
                    <section key="goals" className="glass-bento p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Target className="w-4 h-4 text-[var(--accent)]" />
                          <h2 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                            Goals &amp; Habits
                          </h2>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={onQuickAddGoal}
                            className="text-xs font-semibold text-[var(--accent)] cursor-pointer"
                          >
                            + Goal
                          </button>
                          <span className="text-xs font-mono-num text-[var(--text-secondary)]">
                            {habitsDone}/{dayContext.habits.length} habits
                          </span>
                        </div>
                      </div>

                      {activeGoals.length === 0 ? (
                        <div className="text-xs text-[var(--text-secondary)] py-2">
                          Create a personal goal to track weekly milestones.
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {activeGoals.map((goal) => (
                            <button
                              key={goal.id}
                              type="button"
                              onClick={() => onNavigate('goals')}
                              className="w-full text-left space-y-1.5 group cursor-pointer"
                            >
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)] truncate">
                                  {goal.title}
                                </span>
                                <span className="font-mono-num font-bold text-[var(--accent)]">
                                  {goal.progress}%
                                </span>
                              </div>
                              <div className="h-1.5 rounded-full bg-slate-900/[0.08] dark:bg-white/[0.08] overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                                  style={{ width: `${goal.progress}%` }}
                                />
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </section>
                  );
                }
                if (widgetKey === 'upcomingEvents' && settings.dashboardWidgets.upcomingEvents) {
                  return (
                    <section key="upcomingEvents" className="glass-bento p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <CalendarIcon className="w-4 h-4 text-[var(--accent)]" />
                          <h2 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                            Upcoming Events
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate('calendar')}
                          className="text-xs font-semibold text-[var(--accent)] cursor-pointer"
                        >
                          Calendar →
                        </button>
                      </div>

                      {upcomingEvents.length === 0 ? (
                        <div className="text-xs text-[var(--text-secondary)] py-1">
                          No upcoming calendar events.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {upcomingEvents.map((ev) => (
                            <button
                              key={ev.id}
                              type="button"
                              onClick={() => onNavigate('calendar')}
                              className="w-full flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--surface-elevated)] hover:border-[var(--accent)]/40 border border-transparent text-left text-xs cursor-pointer transition-colors"
                            >
                              <span className="font-semibold text-[var(--text-primary)] truncate">
                                {ev.title}
                              </span>
                              <span className="font-mono-num text-[var(--text-secondary)] shrink-0">
                                {formatDateReadable(ev.date, settings.dateFormat)}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </section>
                  );
                }
                return null;
              })}

            <DailyAffirmationCard
              today={today}
              language={settings.language}
              onSavedToDiary={onRefresh}
            />
          </div>
        </div>
      </div>

      {/* ================================================================
          MODALS (Adaptive Light & Dark Surfaces)
         ================================================================ */}
      <GlassModal
        open={plannerOpen}
        onClose={() => setPlannerOpen(false)}
        title="AI Daily Planner"
        subtitle="Gemini analyzes your tasks, routines & goals to craft your hourly plan"
      >
        <div className="space-y-4">
          {plannerLoading ? (
            <div className="py-8 text-center space-y-2">
              <Sparkles className="w-6 h-6 text-[var(--accent)] mx-auto animate-pulse" />
              <div className="text-sm font-semibold">Building your optimal hourly schedule...</div>
              <p className="text-xs text-[var(--text-secondary)]">
                Reviewing pending tasks, active goals, and open hours today.
              </p>
            </div>
          ) : plannerError ? (
            <div className="p-3 rounded-xl border border-[var(--danger)]/40 bg-[var(--danger)]/10 text-xs text-[var(--danger)]">
              {plannerError}
            </div>
          ) : dailyPlan ? (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-[var(--accent)]/10 border border-[var(--accent)]/30 space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                  Top Focus: {dailyPlan.focusGoal}
                </div>
                <p className="text-xs leading-relaxed text-[var(--text-primary)]">
                  {dailyPlan.summary}
                </p>
              </div>

              <div className="space-y-2.5 max-h-[50vh] overflow-y-auto pr-1">
                {dailyPlan.blocks.map((block, idx) => {
                  const isSaved = Boolean(savedBlocks[idx]);
                  const isSaving = savingBlockIdx === idx;
                  return (
                    <div
                      key={`${block.time}-${idx}`}
                      className="p-3 rounded-2xl border border-[var(--glass-border-subtle)] bg-[var(--surface-elevated)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono-num font-bold text-[var(--accent)]">
                            {formatTimeDisplay(block.time, settings.timeFormat)} –{' '}
                            {formatTimeDisplay(block.endTime, settings.timeFormat)}
                          </span>
                          <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                            · {block.category}
                          </span>
                          <span className="text-[10px] font-semibold text-[var(--text-secondary)]">
                            · {block.priority}
                          </span>
                        </div>
                        <div className="text-sm font-semibold text-[var(--text-primary)]">
                          {block.title}
                        </div>
                        <p className="text-xs text-[var(--text-secondary)]">{block.reason}</p>
                      </div>

                      <button
                        type="button"
                        disabled={isSaved || isSaving}
                        onClick={() => handleSavePlannerBlock(block, idx)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer ${
                          isSaved ? 'glass-button text-[var(--success)]' : 'glass-button-primary text-white'
                        }`}
                      >
                        {isSaved
                          ? 'Saved'
                          : isSaving
                            ? 'Saving...'
                            : block.actionType === 'create_routine'
                              ? '+ Routine'
                              : '+ Task'}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[var(--glass-border-subtle)]">
                <span className="text-[11px] text-[var(--text-muted)]">
                  Powered by {dailyPlan.modelUsed}
                </span>
                <button
                  type="button"
                  onClick={handleOpenAiDailyPlanner}
                  className="glass-button px-3.5 py-1.5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Regenerate</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </GlassModal>

      <GlassModal
        open={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        title="Customize Dashboard Widgets"
        subtitle="Show, hide, or reorder Home widgets cleanly"
      >
        <div className="space-y-2.5">
          {orderedHomeWidgetKeys.map((key, idx) => (
            <div
              key={key}
              className="p-3 rounded-xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)] flex items-center justify-between gap-2"
            >
              <div className="flex-1 min-w-0">
                <LiquidGlassSwitch
                  checked={settings.dashboardWidgets[key]}
                  label={widgetLabels[key] || key}
                  onChange={() => toggleWidget(key)}
                />
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => moveWidgetOrder(idx, -1)}
                  disabled={idx === 0}
                  aria-label={`Move ${widgetLabels[key] || key} up`}
                  className="glass-button px-2 py-1 text-xs disabled:opacity-35"
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => moveWidgetOrder(idx, 1)}
                  disabled={idx === orderedHomeWidgetKeys.length - 1}
                  aria-label={`Move ${widgetLabels[key] || key} down`}
                  className="glass-button px-2 py-1 text-xs disabled:opacity-35"
                >
                  ↓
                </button>
              </div>
            </div>
          ))}
          <div className="pt-2 flex justify-between items-center">
            <button
              type="button"
              onClick={resetWidgetOrder}
              className="glass-button px-3 py-1.5 text-xs text-[var(--text-secondary)]"
            >
              Reset Layout
            </button>
            <button
              type="button"
              onClick={() => setCustomizeOpen(false)}
              className="glass-button-primary px-4 py-1.5 text-xs font-semibold"
            >
              Done
            </button>
          </div>
        </div>
      </GlassModal>

      <GlassModal
        open={breakdownOpen}
        onClose={() => setBreakdownOpen(false)}
        title="Daily Momentum Breakdown"
        subtitle={`${dayContext.productivityScore}% overall completion on ${formatDateReadable(today, settings.dateFormat)}`}
      >
        <div className="space-y-3">
          {[
            {
              label: 'Tasks Completed',
              value: `${completedTasks}/${dayContext.tasks.length}`,
              pct:
                dayContext.tasks.length > 0
                  ? Math.round((completedTasks / dayContext.tasks.length) * 100)
                  : 0,
              color: 'var(--success)',
            },
            {
              label: 'Routine Blocks',
              value: `${completedRoutines}/${dayContext.routines.length}`,
              pct:
                dayContext.routines.length > 0
                  ? Math.round((completedRoutines / dayContext.routines.length) * 100)
                  : 0,
              color: 'var(--accent)',
            },
            {
              label: 'Hydration Goal',
              value: `${formatWaterAmount(waterMetrics.totalMl)} / ${formatWaterAmount(waterMetrics.goalMl)}`,
              pct: waterMetrics.percent,
              color: 'var(--accent-cyan)',
            },
            {
              label: 'Focus Time',
              value: `${focusMinutesToday}m / ${settings.dailyFocusGoalMinutes}m`,
              pct: Math.min(
                100,
                Math.round((focusMinutesToday / Math.max(1, settings.dailyFocusGoalMinutes)) * 100)
              ),
              color: 'var(--accent-secondary)',
            },
            {
              label: 'Daily Habits',
              value: `${habitsDone}/${dayContext.habits.length}`,
              pct:
                dayContext.habits.length > 0
                  ? Math.round((habitsDone / dayContext.habits.length) * 100)
                  : 0,
              color: 'var(--warning)',
            },
          ].map((row) => (
            <div key={row.label} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--text-primary)]">{row.label}</span>
                <span className="font-mono-num text-[var(--text-secondary)]">
                  {row.value} · {row.pct}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-900/[0.08] dark:bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${row.pct}%`, backgroundColor: row.color }}
                />
              </div>
            </div>
          ))}

          <div className="pt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setBreakdownOpen(false);
                void handleOpenAiDailyPlanner();
              }}
              className="glass-button-primary flex-1 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 text-white cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Optimize Rest of Day with AURAA</span>
            </button>
          </div>
        </div>
      </GlassModal>

      <MasterBrainModal
        open={masterBrainOpen}
        onClose={() => setMasterBrainOpen(false)}
        data={data}
        onRefresh={onRefresh}
        onNavigate={onNavigate}
        onTriggerAiDailyPlanner={handleOpenAiDailyPlanner}
      />

      <GlassModal
        open={affirmationModalOpen}
        onClose={() => setAffirmationModalOpen(false)}
        title="Daily Affirmation"
        subtitle="Daily positive thoughts · Focus, Calm & Inspiration"
      >
        <DailyAffirmationCard
          today={today}
          language={settings.language}
          onSavedToDiary={onRefresh}
        />
      </GlassModal>

      <DailyReportModal
        open={dailyReportOpen}
        onClose={() => setDailyReportOpen(false)}
        data={data}
      />

      <WeeklyReviewModal
        open={weeklyReviewOpen}
        onClose={() => setWeeklyReviewOpen(false)}
        data={data}
      />
      <MonthlyReviewModal
        open={monthlyReviewOpen}
        onClose={() => setMonthlyReviewOpen(false)}
        data={data}
        onRefresh={onRefresh}
      />

      <SmartScheduleModal
        open={smartScheduleOpen}
        onClose={() => setSmartScheduleOpen(false)}
        data={data}
        onOptimizeWithAi={handleOpenAiDailyPlanner}
      />
    </div>
  );
};
