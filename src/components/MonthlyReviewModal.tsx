import React, { useMemo, useState } from 'react';
import { BookOpen, Calendar, Check, CheckCircle2, Copy, FilePlus2, Flame, Target, Timer } from 'lucide-react';
import type { BootstrapData } from '../api/client';
import { api } from '../api/client';
import { GlassModal } from './GlassModal';
import { GlassSelect } from './GlassSelect';

interface MonthlyReviewModalProps {
  open: boolean;
  onClose: () => void;
  data: BootstrapData;
  onRefresh?: () => Promise<void>;
}

export const MonthlyReviewModal: React.FC<MonthlyReviewModalProps> = ({ open, onClose, data, onRefresh }) => {
  const defaultMonth = data.today.slice(0, 7);
  const [selectedMonth, setSelectedMonth] = useState(defaultMonth);
  const [copied, setCopied] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  const availableMonths = useMemo(() => {
    const set = new Set<string>([defaultMonth]);
    for (const t of data.tasks) if (t.dueDate?.length >= 7) set.add(t.dueDate.slice(0, 7));
    for (const o of data.routineOccurrences) if (o.date?.length >= 7) set.add(o.date.slice(0, 7));
    for (const j of data.journals) if (j.date?.length >= 7) set.add(j.date.slice(0, 7));
    for (const f of data.focusSessions) if (f.date?.length >= 7) set.add(f.date.slice(0, 7));
    return Array.from(set).sort((a, b) => b.localeCompare(a)).slice(0, 12);
  }, [defaultMonth, data.tasks, data.routineOccurrences, data.journals, data.focusSessions]);

  const summary = useMemo(() => {
    const monthTasks = data.tasks.filter((t) => t.dueDate.startsWith(selectedMonth));
    const tasksCompleted = monthTasks.filter((t) => t.status === 'Completed').length;
    const taskRate = monthTasks.length > 0 ? Math.round((tasksCompleted / monthTasks.length) * 100) : 0;

    const monthOccs = data.routineOccurrences.filter((o) => o.date.startsWith(selectedMonth));
    const routinesDone = monthOccs.filter((o) => o.status === 'completed').length;
    const routinesSkipped = monthOccs.filter((o) => o.status === 'skipped' || o.status === 'rescheduled').length;
    const routineRate = monthOccs.length > 0 ? Math.round((routinesDone / monthOccs.length) * 100) : 0;

    const habitHits = data.habits.reduce(
      (sum, h) => sum + (h.entries?.filter((e) => e.date.startsWith(selectedMonth) && e.completed).length || 0),
      0
    );

    const monthFocus = data.focusSessions.filter((f) => f.date.startsWith(selectedMonth));
    const focusMins = monthFocus.reduce((s, f) => s + f.actualMinutes, 0);
    const studyMins = data.studySessions
      .filter((s) => s.date.startsWith(selectedMonth))
      .reduce((s, x) => s + x.durationMinutes, 0);
    const workMins = data.workSessions
      .filter((w) => w.date.startsWith(selectedMonth))
      .reduce((s, x) => s + x.durationMinutes, 0);

    const monthJournals = data.journals.filter((j) => j.date.startsWith(selectedMonth));
    const monthDiaryLogs = data.diaryLogs.filter((d) => d.date.startsWith(selectedMonth));
    const totalJournalActivity = monthJournals.length + monthDiaryLogs.length;

    const moodCounts = new Map<string, number>();
    for (const j of monthJournals) moodCounts.set(j.mood, (moodCounts.get(j.mood) || 0) + 1);
    for (const d of monthDiaryLogs) moodCounts.set(d.mood, (moodCounts.get(d.mood) || 0) + 1);
    const topMood = Array.from(moodCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || 'No mood data';

    const activeGoals = data.goals.filter((g) => g.status === 'Active');
    const avgGoalProgress =
      activeGoals.length > 0
        ? Math.round(activeGoals.reduce((s, g) => s + g.progress, 0) / activeGoals.length)
        : 0;

    return {
      tasksTotal: monthTasks.length,
      tasksCompleted,
      taskRate,
      routinesTotal: monthOccs.length,
      routinesDone,
      routinesSkipped,
      routineRate,
      habitHits,
      focusSessions: monthFocus.length,
      focusMins,
      studyMins,
      workMins,
      journalDays: monthJournals.length,
      diaryEntries: monthDiaryLogs.length,
      totalJournalActivity,
      topMood,
      activeGoalsCount: activeGoals.length,
      avgGoalProgress,
    };
  }, [data, selectedMonth]);

  const monthLabel = useMemo(() => {
    const [y, m] = selectedMonth.split('-').map(Number);
    if (!y || !m) return selectedMonth;
    return new Date(y, m - 1, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' });
  }, [selectedMonth]);

  const buildReportText = () =>
    [
      `MY DAY OS — Monthly Review (${monthLabel})`,
      `Tasks: ${summary.tasksCompleted}/${summary.tasksTotal} completed (${summary.taskRate}%)`,
      `Routines: ${summary.routinesDone}/${summary.routinesTotal} completed (${summary.routineRate}% · ${summary.routinesSkipped} skipped/postponed)`,
      `Habits: ${summary.habitHits} check-ins across ${data.habits.length} active habits`,
      `Deep Focus: ${summary.focusMins}m across ${summary.focusSessions} sessions | Study: ${summary.studyMins}m | Work: ${summary.workMins}m`,
      `Journal & Diary: ${summary.journalDays} daily entries, ${summary.diaryEntries} time logs (Top mood: ${summary.topMood})`,
      `Goals: ${summary.activeGoalsCount} active (Avg progress: ${summary.avgGoalProgress}%)`,
    ].join('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildReportText());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard denial
    }
  };

  const handleSaveAsNote = async () => {
    setSavingNote(true);
    try {
      await api.post('/api/notes', {
        title: `Monthly Review — ${monthLabel}`,
        content: buildReportText(),
        category: 'Personal',
        tags: ['monthly-review', selectedMonth],
        linkedDate: data.today,
      });
      setSavedNotice('Saved summary to your Notes.');
      if (onRefresh) await onRefresh();
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <GlassModal
      open={open}
      onClose={onClose}
      title="Monthly Life Review"
      subtitle="Honest monthly summary computed directly from your saved SQLite records"
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <Calendar className="w-4 h-4 text-[var(--accent)]" />
            <span className="font-semibold text-[var(--text-primary)]">{monthLabel}</span>
          </div>
          <GlassSelect
            value={selectedMonth}
            onChange={(val) => {
              setSelectedMonth(val);
              setSavedNotice('');
            }}
            ariaLabel="Select month for review"
            className="px-3 py-1.5 text-xs font-mono-num"
            options={availableMonths.map((m) => ({ value: m, label: m }))}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)] space-y-1">
            <div className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-[var(--success)]" /> Tasks
            </div>
            <div className="text-xl font-bold font-mono-num">{summary.taskRate}%</div>
            <div className="text-[11px] text-[var(--text-muted)] font-mono-num">
              {summary.tasksCompleted}/{summary.tasksTotal} done
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)] space-y-1">
            <div className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1">
              <Flame className="w-3.5 h-3.5 text-[var(--warning)]" /> Routines
            </div>
            <div className="text-xl font-bold font-mono-num">{summary.routineRate}%</div>
            <div className="text-[11px] text-[var(--text-muted)] font-mono-num">
              {summary.routinesDone}/{summary.routinesTotal} blocks
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)] space-y-1">
            <div className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1">
              <Timer className="w-3.5 h-3.5 text-[var(--accent)]" /> Focus Time
            </div>
            <div className="text-xl font-bold font-mono-num">{summary.focusMins}m</div>
            <div className="text-[11px] text-[var(--text-muted)] font-mono-num">
              {summary.focusSessions} sessions
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)] space-y-1">
            <div className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1">
              <BookOpen className="w-3.5 h-3.5 text-[var(--accent-cyan)]" /> Journal
            </div>
            <div className="text-xl font-bold font-mono-num">{summary.totalJournalActivity}</div>
            <div className="text-[11px] text-[var(--text-muted)] truncate">
              Mood: {summary.topMood}
            </div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)] space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold flex items-center gap-1.5">
              <Target className="w-4 h-4 text-[var(--accent)]" /> Study, Work &amp; Habits Breakdown
            </span>
            <span className="font-mono-num text-[var(--text-secondary)]">
              {summary.habitHits} habit check-ins
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-[11px] text-[var(--text-secondary)]">
            <div className="p-2.5 rounded-xl bg-[var(--surface-card)]">
              Study logged: <strong className="font-mono-num text-[var(--text-primary)]">{summary.studyMins} mins</strong>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--surface-card)]">
              Work logged: <strong className="font-mono-num text-[var(--text-primary)]">{summary.workMins} mins</strong>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--surface-card)]">
              Active Goals avg: <strong className="font-mono-num text-[var(--text-primary)]">{summary.avgGoalProgress}%</strong>
            </div>
          </div>
        </div>

        {savedNotice && (
          <div className="text-xs text-[var(--success)] font-medium">{savedNotice}</div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <button
            type="button"
            onClick={handleCopy}
            className="glass-button px-3.5 py-2 text-xs font-medium inline-flex items-center gap-1.5"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[var(--success)]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy Summary'}</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSaveAsNote}
              disabled={savingNote}
              className="glass-button-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>{savingNote ? 'Saving...' : 'Save Summary Note'}</span>
            </button>
            <button type="button" onClick={onClose} className="glass-button px-4 py-2 text-xs">
              Close
            </button>
          </div>
        </div>
      </div>
    </GlassModal>
  );
};
