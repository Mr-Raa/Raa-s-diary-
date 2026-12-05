import React, { useEffect, useMemo, useState } from 'react';
import {
  AlarmClock,
  BellRing,
  CheckSquare,
  Clock,
  Download,
  Droplets,
  Edit3,
  Minus,
  Plus,
  Smartphone,
  Sun,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type { BootstrapData } from '../api/client';
import { api } from '../api/client';
import type { Alarm, AlarmRepeatMode, AlarmTone, AlarmType } from '../types';
import { formatTimeDisplay } from '../utils/dateLogic';
import {
  formatMinutesCountdown,
  getIntervalScheduleTimes,
  getNextUpcomingAlarm,
  parseCustomTimeList,
} from '../utils/alarmLogic';
import { isAlarmAudioUnlocked, playToneOnce, unlockAlarmAudio } from '../utils/alarmAudio';
import { t } from '../utils/i18n';
import { GlassModal } from './GlassModal';
import { GlassSelect } from './GlassSelect';
import { LiquidGlassSwitch } from './LiquidGlass';

interface AlarmsViewProps {
  data: BootstrapData;
  onRefresh: () => Promise<void>;
  onTestTriggerAlarm: (alarm: Alarm) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function getCurrentHHmmAndDay(timezone: string): { hhmm: string; day: number } {
  const now = new Date();
  const timeStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone || 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);
  const weekdayShort = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone || 'Asia/Kolkata',
    weekday: 'short',
  }).format(now);
  const map: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return { hhmm: timeStr, day: map[weekdayShort] ?? now.getDay() };
}

export const AlarmsView: React.FC<AlarmsViewProps> = ({ data, onRefresh, onTestTriggerAlarm }) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Alarm | null>(null);
  const [nowInfo, setNowInfo] = useState(() => getCurrentHHmmAndDay(data.settings.timezone));

  // Form fields
  const [title, setTitle] = useState('');
  const [reminderNote, setReminderNote] = useState('');
  const [alarmType, setAlarmType] = useState<AlarmType>('custom');
  const [time, setTime] = useState('07:00');
  const [repeatMode, setRepeatMode] = useState<AlarmRepeatMode>('daily');
  const [selectedDays, setSelectedDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [intervalMinutes, setIntervalMinutes] = useState(90);
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('21:00');
  const [tone, setTone] = useState<AlarmTone>('crystal');
  const [snoozeMinutes, setSnoozeMinutes] = useState(5);
  const [waterScheduleMode, setWaterScheduleMode] = useState<'interval' | 'custom_times'>('interval');
  const [customWaterTimes, setCustomWaterTimes] = useState<string[]>([
    '08:00',
    '10:30',
    '13:00',
    '15:30',
    '18:00',
    '20:30',
  ]);
  const [newCustomTime, setNewCustomTime] = useState('09:00');
  const [iphoneSyncOpen, setIphoneSyncOpen] = useState(false);
  const [audioReady, setAudioReady] = useState(() => isAlarmAudioUnlocked());
  const [notifPermission, setNotifPermission] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [errorMsg, setErrorMsg] = useState('');

  const previewIntervalSlots = useMemo(
    () => getIntervalScheduleTimes(startTime, endTime, intervalMinutes),
    [startTime, endTime, intervalMinutes]
  );

  const handleEnableAppAlerts = async () => {
    const unlocked = unlockAlarmAudio();
    setAudioReady(unlocked);
    playToneOnce('crystal');
    if (typeof window !== 'undefined' && 'Notification' in window) {
      try {
        const perm = await Notification.requestPermission();
        setNotifPermission(perm);
      } catch {
        // ignore permission prompt error
      }
    }
  };

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowInfo(getCurrentHHmmAndDay(data.settings.timezone));
    }, 15000);
    return () => window.clearInterval(id);
  }, [data.settings.timezone]);

  const nextAlarm = useMemo(
    () => getNextUpcomingAlarm(data.alarms, nowInfo.hhmm, nowInfo.day),
    [data.alarms, nowInfo]
  );

  const openPreset = (preset: 'wakeup' | 'water' | 'custom') => {
    setEditing(null);
    setErrorMsg('');
    if (preset === 'wakeup') {
      setAlarmType('wakeup');
      setTitle('Morning Wake-Up Alarm');
      setReminderNote('Wake up fresh, stretch 5 mins & drink warm water');
      setTime('06:00');
      setRepeatMode('daily');
      setTone('sunrise');
      setSnoozeMinutes(5);
    } else if (preset === 'water') {
      setAlarmType('water');
      setTitle('Drink Water Reminder');
      setReminderNote('Drink 1 glass (250ml) of water right now');
      setTime('08:00');
      setRepeatMode('interval');
      setWaterScheduleMode('interval');
      setIntervalMinutes(90);
      setStartTime('08:00');
      setEndTime('21:00');
      setTone('waterdrop');
      setSnoozeMinutes(10);
    } else {
      setAlarmType('task');
      setTitle('');
      setReminderNote('');
      setTime('10:00');
      setRepeatMode('daily');
      setWaterScheduleMode('interval');
      setTone('crystal');
      setSnoozeMinutes(5);
    }
    setModalOpen(true);
  };

  const openEdit = (a: Alarm) => {
    setEditing(a);
    setErrorMsg('');
    setTitle(a.title);
    setReminderNote(a.reminderNote);
    setAlarmType(a.alarmType);
    setTime(a.time);
    setRepeatMode(a.repeatMode);
    setWaterScheduleMode('interval');
    setSelectedDays(a.selectedDays.length ? a.selectedDays : [1, 2, 3, 4, 5]);
    setIntervalMinutes(a.intervalMinutes || 60);
    setStartTime(a.startTime || '08:00');
    setEndTime(a.endTime || '21:00');
    setTone(a.tone);
    setSnoozeMinutes(a.snoozeMinutes || 5);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg('Please enter an alarm title.');
      return;
    }

    if (!editing && alarmType === 'water' && waterScheduleMode === 'custom_times') {
      const normalized = parseCustomTimeList(customWaterTimes);
      if (normalized.length === 0) {
        setErrorMsg('Please add at least 1 water reminder time.');
        return;
      }
      for (const slotTime of normalized) {
        await api.post('/api/alarms', {
          title: `${title.trim()} (${formatTimeDisplay(slotTime, data.settings.timeFormat)})`,
          reminderNote: reminderNote.trim() || 'Drink 1 glass (250ml) of water',
          alarmType: 'water',
          time: slotTime,
          repeatMode: 'daily',
          selectedDays: [],
          intervalMinutes: 60,
          startTime: slotTime,
          endTime: slotTime,
          tone,
          enabled: true,
          snoozeMinutes,
        });
      }
      setModalOpen(false);
      await onRefresh();
      return;
    }

    const payload = {
      title: title.trim(),
      reminderNote: reminderNote.trim(),
      alarmType,
      time: repeatMode === 'interval' ? startTime : time,
      repeatMode,
      selectedDays: repeatMode === 'selected_days' ? selectedDays : [],
      intervalMinutes: Math.max(15, Math.min(240, Number(intervalMinutes) || 60)),
      startTime,
      endTime,
      tone,
      enabled: editing ? editing.enabled : true,
      snoozeMinutes,
    };
    if (editing) {
      await api.put(`/api/alarms/${editing.id}`, payload);
    } else {
      await api.post('/api/alarms', payload);
    }
    setModalOpen(false);
    await onRefresh();
  };

  const updateWater = async (delta: number) => {
    await api.post('/api/water', { date: data.today, delta });
    await onRefresh();
  };

  const getTypeIcon = (type: AlarmType) => {
    if (type === 'wakeup') return <Sun className="w-5 h-5 text-[var(--warning)]" />;
    if (type === 'water') return <Droplets className="w-5 h-5 text-[var(--accent-cyan)]" />;
    if (type === 'task') return <CheckSquare className="w-5 h-5 text-[var(--accent)]" />;
    if (type === 'routine') return <Clock className="w-5 h-5 text-[var(--accent-secondary)]" />;
    return <AlarmClock className="w-5 h-5 text-[var(--accent)]" />;
  };

  const waterPct = Math.min(
    100,
    Math.round((data.waterIntake.glasses / Math.max(1, data.waterIntake.targetGlasses)) * 100)
  );

  return (
    <div className="space-y-3 sm:space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">{t(data.settings.language, 'alarmsHeader')}</h1>
          <p className="hidden sm:block text-xs text-[var(--text-secondary)] mt-0.5">
            {t(data.settings.language, 'alarmsSub')}
          </p>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 max-md:flex-nowrap max-md:overflow-x-auto max-md:no-scrollbar max-md:-mx-3 max-md:px-3 md:flex-wrap">
          <button
            type="button"
            onClick={() => openPreset('wakeup')}
            className="glass-button px-3 sm:px-3.5 py-2 text-xs font-semibold flex items-center gap-1.5 min-h-[38px] sm:min-h-[40px] shrink-0 whitespace-nowrap"
          >
            <Sun className="w-3.5 h-3.5 text-[var(--warning)]" />
            <span>+ Wake-Up</span>
          </button>
          <button
            type="button"
            onClick={() => openPreset('water')}
            className="glass-button px-3 sm:px-3.5 py-2 text-xs font-semibold flex items-center gap-1.5 min-h-[38px] sm:min-h-[40px] shrink-0 whitespace-nowrap"
          >
            <Droplets className="w-3.5 h-3.5 text-[var(--accent-cyan)]" />
            <span>{t(data.settings.language, 'addWaterAlarm')}</span>
          </button>
          <button
            type="button"
            onClick={() => setIphoneSyncOpen(true)}
            className="glass-button px-3 sm:px-3.5 py-2 text-xs font-semibold flex items-center gap-1.5 min-h-[38px] sm:min-h-[40px] shrink-0 whitespace-nowrap text-[var(--accent)]"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>iPhone Auto-Alarm</span>
          </button>
          <button
            type="button"
            onClick={() => openPreset('custom')}
            className="glass-button-primary px-3.5 sm:px-4 py-2 text-xs font-semibold flex items-center gap-1.5 min-h-[38px] sm:min-h-[40px] shrink-0 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>New Alarm</span>
          </button>
        </div>
      </div>

      {/* Top Hero Row: Next Alarm Countdown + Daily Water Hydration Tracker */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-5">
        <div className="lg:col-span-7 glass p-3.5 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
                Next Scheduled Alarm
              </div>
              {nextAlarm ? (
                <>
                  <div className="text-3xl sm:text-4xl font-bold font-mono-num tracking-tight">
                    {formatTimeDisplay(nextAlarm.time, data.settings.timeFormat)}
                  </div>
                  <div className="text-sm font-semibold mt-1">{nextAlarm.alarm.title}</div>
                  {nextAlarm.alarm.reminderNote && (
                    <p className="text-xs text-[var(--text-secondary)]">
                      Reminder: {nextAlarm.alarm.reminderNote}
                    </p>
                  )}
                </>
              ) : (
                <div className="text-sm text-[var(--text-muted)] py-2">
                  No active alarms enabled. Turn on or create an alarm below.
                </div>
              )}
            </div>
            {nextAlarm && (
              <div className="text-right shrink-0 space-y-2">
                <div className="text-xs font-mono-num px-3 py-1.5 rounded-xl bg-[var(--accent)]/15 border border-[var(--accent)]/35 text-[var(--text-primary)] font-semibold">
                  {formatMinutesCountdown(nextAlarm.minutesUntil)}
                </div>
                <button
                  type="button"
                  onClick={() => onTestTriggerAlarm(nextAlarm.alarm)}
                  className="glass-button px-3 py-1.5 text-[11px] font-medium flex items-center gap-1.5 ml-auto"
                >
                  <BellRing className="w-3.5 h-3.5" />
                  <span>Test Ring</span>
                </button>
              </div>
            )}
          </div>
          <div className="border-t border-[var(--glass-border-subtle)] pt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="/api/alarms/export.ics"
                download="mydayos-iphone-alarms.ics"
                className="glass-button-primary px-3 py-1.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1.5 text-white"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Sync to iPhone (.ICS)</span>
              </a>
              <button
                type="button"
                onClick={handleEnableAppAlerts}
                className="glass-button px-3 py-1.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1.5"
              >
                <Volume2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>
                  {notifPermission === 'granted' && audioReady
                    ? 'App Alerts & Sound Ready ✓'
                    : 'Enable Sound & Alerts'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setIphoneSyncOpen(true)}
                className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
              >
                How iPhone Auto-Ring works →
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 glass p-3.5 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[var(--accent-cyan)]/15 flex items-center justify-center">
                <Droplets className="w-5 h-5 text-[var(--accent-cyan)]" />
              </div>
              <div>
                <h2 className="text-base font-semibold">Today&apos;s Water Tracker</h2>
                <p className="text-[11px] text-[var(--text-secondary)]">Paired with Hydration Alarm</p>
              </div>
            </div>
            <div className="text-xl font-bold font-mono-num">
              {data.waterIntake.glasses} / {data.waterIntake.targetGlasses}
            </div>
          </div>

          <div className="space-y-2">
            <div className="w-full h-2.5 rounded-full bg-slate-900/[0.08] dark:bg-white/[0.08] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${waterPct}%`,
                  background: 'linear-gradient(90deg, var(--accent-cyan), var(--accent))',
                }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
              <span>{data.waterIntake.glasses * 250} ml drunk today</span>
              <span>{waterPct}% of daily target</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => updateWater(-1)}
              aria-label="Remove 1 glass of water"
              className="glass-button px-3 py-2 text-xs flex items-center gap-1"
            >
              <Minus className="w-3.5 h-3.5" />
              <span>1 Glass</span>
            </button>
            <button
              type="button"
              onClick={() => updateWater(1)}
              className="glass-button-primary flex-1 py-2 text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Drink +1 Glass (250ml)</span>
            </button>
          </div>
        </div>
      </div>

      {/* Alarms List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
        {data.alarms.map((a) => {
          const slots =
            a.repeatMode === 'interval'
              ? getIntervalScheduleTimes(a.startTime, a.endTime, a.intervalMinutes)
              : [];
          return (
            <div
              key={a.id}
              className={`glass p-3.5 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4 transition-opacity ${
                a.enabled ? '' : 'opacity-60'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)] flex items-center justify-center shrink-0">
                    {getTypeIcon(a.alarmType)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-2xl font-bold font-mono-num leading-tight">
                      {a.repeatMode === 'interval'
                        ? `Every ${a.intervalMinutes}m`
                        : formatTimeDisplay(a.time, data.settings.timeFormat)}
                    </div>
                    <div className="text-sm font-semibold mt-0.5 truncate">{a.title}</div>
                    {a.reminderNote && (
                      <p className="text-xs text-[var(--text-secondary)] mt-1">{a.reminderNote}</p>
                    )}
                  </div>
                </div>

                <LiquidGlassSwitch
                  checked={a.enabled}
                  ariaLabel={`Toggle ${a.title}`}
                  onChange={async (next) => {
                    await api.post(`/api/alarms/${a.id}/toggle`, { enabled: next });
                    await onRefresh();
                  }}
                />
              </div>

              <div className="flex flex-col gap-2 pt-3 border-t border-[var(--glass-border-subtle)] text-[11px] text-[var(--text-muted)]">
                {a.repeatMode === 'interval' && slots.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    {slots.slice(0, 6).map((slot) => (
                      <span
                        key={slot}
                        className="px-2 py-0.5 rounded-full bg-[var(--accent-cyan)]/10 border border-[var(--accent-cyan)]/25 text-[10px] font-mono-num text-[var(--text-primary)]"
                      >
                        {formatTimeDisplay(slot, data.settings.timeFormat)}
                      </span>
                    ))}
                    {slots.length > 6 && (
                      <span className="text-[10px] text-[var(--text-secondary)] font-medium">
                        +{slots.length - 6} more
                      </span>
                    )}
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    {a.repeatMode === 'interval' ? (
                      <span>
                        Window {formatTimeDisplay(a.startTime, data.settings.timeFormat)} –{' '}
                        {formatTimeDisplay(a.endTime, data.settings.timeFormat)} · {slots.length} reminders/day
                      </span>
                    ) : a.repeatMode === 'selected_days' ? (
                      <span>{a.selectedDays.map((d) => WEEKDAYS[d]).join(', ')}</span>
                    ) : (
                      <span className="capitalize">{a.repeatMode} · Tone: {a.tone}</span>
                    )}
                  </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onTestTriggerAlarm(a)}
                    aria-label={`Test ring ${a.title}`}
                    className="glass-button px-2.5 py-1.5 text-[11px] flex items-center gap-1"
                  >
                    <Volume2 className="w-3 h-3" />
                    <span>Test</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(a)}
                    aria-label={`Edit ${a.title}`}
                    className="glass-button p-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.del(`/api/alarms/${a.id}`);
                      await onRefresh();
                    }}
                    aria-label={`Delete ${a.title}`}
                    className="glass-button p-1.5 text-[var(--danger)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add/Edit Alarm Modal */}
      <GlassModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Alarm & Reminder' : 'Create Smart Alarm'}
        subtitle="Set exact time, reminder message of what to do, and alarm sound."
      >
        <form onSubmit={handleSave} className="space-y-4">
          {errorMsg && <p className="text-xs text-[var(--danger)]">{errorMsg}</p>}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Alarm Category</label>
              <GlassSelect
                value={alarmType}
                onChange={(val) => {
                  const next = val as AlarmType;
                  setAlarmType(next);
                  if (next === 'water') setRepeatMode('interval');
                }}
                ariaLabel="Alarm Category"
                className="w-full px-3 py-2 text-sm"
                options={[
                  { value: 'wakeup', label: 'Wake-Up Alarm' },
                  { value: 'water', label: 'Water Hydration Reminder' },
                  { value: 'task', label: 'Task Reminder' },
                  { value: 'routine', label: 'Routine Block' },
                  { value: 'custom', label: 'Custom Reminder' },
                ]}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Repeat Schedule</label>
              <GlassSelect
                value={repeatMode}
                onChange={(val) => setRepeatMode(val as AlarmRepeatMode)}
                ariaLabel="Repeat Schedule"
                className="w-full px-3 py-2 text-sm"
                options={[
                  { value: 'daily', label: 'Every Day' },
                  { value: 'weekdays', label: 'Weekdays (Mon–Fri)' },
                  { value: 'weekends', label: 'Weekends (Sat–Sun)' },
                  { value: 'selected_days', label: 'Custom Days' },
                  { value: 'interval', label: 'Recurring Interval (Water)' },
                  { value: 'once', label: 'Once' },
                ]}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Alarm Title</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Wake up & Morning Walk / Drink Water"
              className="glass-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">What to do at this time? (Reminder Note)</label>
            <input
              value={reminderNote}
              onChange={(e) => setReminderNote(e.target.value)}
              placeholder="e.g., Drink 1 glass water and start Revision Chapter 3"
              className="glass-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>

          {!editing && alarmType === 'water' && (
            <div className="p-2.5 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)] space-y-2">
              <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                Water Reminder Mode (પાણી પીવાનો સમય કેવી રીતે રાખવો?)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setWaterScheduleMode('interval');
                    setRepeatMode('interval');
                  }}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                    waterScheduleMode === 'interval'
                      ? 'glass-button-primary text-white'
                      : 'glass-button text-[var(--text-secondary)]'
                  }`}
                >
                  Auto Interval (Every Xm)
                </button>
                <button
                  type="button"
                  onClick={() => setWaterScheduleMode('custom_times')}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                    waterScheduleMode === 'custom_times'
                      ? 'glass-button-primary text-white'
                      : 'glass-button text-[var(--text-secondary)]'
                  }`}
                >
                  Exact Custom Times
                </button>
              </div>
            </div>
          )}

          {!editing && alarmType === 'water' && waterScheduleMode === 'custom_times' ? (
            <div className="space-y-3 p-3 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)]">
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                Pick Exact Water Drinking Times (તમારા નક્કી કરેલા સમયે રોજ વાગશે)
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="time"
                  value={newCustomTime}
                  onChange={(e) => setNewCustomTime(e.target.value)}
                  className="glass-input flex-1 px-3 py-2 text-sm font-mono-num"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newCustomTime) return;
                    setCustomWaterTimes((prev) => parseCustomTimeList([...prev, newCustomTime]));
                  }}
                  className="glass-button-primary px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Time
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {customWaterTimes.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--accent-cyan)]/14 border border-[var(--accent-cyan)]/35 text-xs font-mono-num text-[var(--text-primary)]"
                  >
                    <span>{formatTimeDisplay(t, data.settings.timeFormat)}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${t}`}
                      onClick={() => setCustomWaterTimes((prev) => prev.filter((x) => x !== t))}
                      className="text-[var(--text-secondary)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          ) : repeatMode === 'interval' ? (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">From</label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="glass-input w-full px-3 py-2 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Until</label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="glass-input w-full px-3 py-2 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Every (mins)</label>
                  <GlassSelect
                    value={String(intervalMinutes)}
                    onChange={(val) => setIntervalMinutes(Number(val))}
                    ariaLabel="Interval minutes"
                    className="w-full px-3 py-2 text-sm font-mono-num"
                    options={[
                      { value: '15', label: '15m' },
                      { value: '20', label: '20m' },
                      { value: '30', label: '30m' },
                      { value: '45', label: '45m' },
                      { value: '60', label: '60m' },
                      { value: '90', label: '90m' },
                      { value: '120', label: '120m' },
                    ]}
                  />
                </div>
              </div>
              {previewIntervalSlots.length > 0 && (
                <div className="p-2.5 rounded-xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)] space-y-1.5">
                  <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    Scheduled Times ({previewIntervalSlots.length}/day):
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {previewIntervalSlots.map((slot) => (
                      <span
                        key={slot}
                        className="px-2 py-0.5 rounded-full bg-[var(--accent-cyan)]/12 text-[10.5px] font-mono-num text-[var(--text-primary)]"
                      >
                        {formatTimeDisplay(slot, data.settings.timeFormat)}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Alarm Time</label>
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="glass-input w-full px-3 py-2 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Snooze (minutes)</label>
                <GlassSelect
                  value={String(snoozeMinutes)}
                  onChange={(val) => setSnoozeMinutes(Number(val))}
                  ariaLabel="Snooze minutes"
                  className="w-full px-3 py-2 text-sm font-mono-num"
                  options={[
                    { value: '5', label: '5 min' },
                    { value: '10', label: '10 min' },
                    { value: '15', label: '15 min' },
                  ]}
                />
              </div>
            </div>
          )}

          {repeatMode === 'selected_days' && (
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((d, idx) => {
                const active = selectedDays.includes(idx);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() =>
                      setSelectedDays((prev) =>
                        prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]
                      )
                    }
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium ${
                      active ? 'glass-button-primary text-white' : 'glass-button'
                    }`}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label className="block text-xs font-medium mb-1">Chime Sound</label>
              <GlassSelect
                value={tone}
                onChange={(val) => setTone(val as AlarmTone)}
                ariaLabel="Chime Sound"
                className="w-full px-3 py-2 text-sm"
                options={[
                  { value: 'crystal', label: 'Crystal Glass Bell' },
                  { value: 'sunrise', label: 'Morning Sunrise' },
                  { value: 'waterdrop', label: 'Liquid Water Drop' },
                  { value: 'pulse', label: 'Focus Pulse' },
                  { value: 'zen', label: 'Zen Sanctuary' },
                  { value: 'harp', label: 'Concert Harp' },
                  { value: 'chime', label: 'Acoustic Chime' },
                  { value: 'ocean', label: 'Ocean Waves' },
                  { value: 'birdsong', label: 'Morning Birdsong' },
                  { value: 'piano', label: 'Grand Piano' },
                  { value: 'bell', label: 'Cathedral Bell' },
                  { value: 'marimba', label: 'Marimba Resonance' },
                  { value: 'flute', label: 'Silver Flute' },
                  { value: 'rainfall', label: 'Gentle Rainfall' },
                  { value: 'cosmic', label: 'Cosmic Resonance' },
                  { value: 'breeze', label: 'Alpine Breeze' },
                  { value: 'sparkle', label: 'Ethereal Sparkle' },
                  { value: 'aurora', label: 'Aurora Borealis' },
                  { value: 'cricket', label: 'Evening Cricket' },
                  { value: 'windchime', label: 'Wind Chime' },
                  { value: 'tibetan', label: 'Tibetan Singing Bowl' },
                  { value: 'bamboo', label: 'Bamboo Flow' },
                  { value: 'dreambell', label: 'Dream Bell' },
                  { value: 'horizon', label: 'Horizon Dawn' },
                  { value: 'twilight', label: 'Twilight Echo' },
                ]}
              />
            </div>
            <button
              type="button"
              onClick={() => playToneOnce(tone)}
              className="glass-button px-3.5 py-2 text-xs font-medium flex items-center gap-1.5 min-h-[38px]"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Preview</span>
            </button>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="glass-button px-4 py-2 text-xs">
              Cancel
            </button>
            <button type="submit" className="glass-button-primary px-5 py-2 text-xs font-semibold">
              {editing ? 'Save Alarm' : 'Create Alarm'}
            </button>
          </div>
        </form>
      </GlassModal>

      {/* iPhone Auto-Alarm Sync Guide & 1-Tap ICS Exporter */}
      <GlassModal
        open={iphoneSyncOpen}
        onClose={() => setIphoneSyncOpen(false)}
        title="iPhone Auto-Alarm Setup"
        subtitle="Make Water & Wake-Up alarms alert automatically on iPhone at exact times"
      >
        <div className="space-y-4 text-xs">
          <div className="p-3.5 rounded-2xl bg-[var(--accent)]/10 border border-[var(--accent)]/30 space-y-2.5">
            <div className="font-bold text-sm text-[var(--text-primary)] flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[var(--accent)]" />
              <span>1. iPhone Native Calendar Auto-Alerts (Lock Screen, Even Offline)</span>
            </div>
            <p className="text-[var(--text-secondary)] leading-relaxed">
              iPhone ની સિક્યોરિટી મુજબ બંધ browser/PWA માં web alarm જાતે ન વાગી શકે — પરંતુ <strong>1-Tap .ICS</strong> થી તમારા બધા Wake-Up અને પાણી પીવાના time સીધા iPhone Calendar માં native alarm alert (`VALARM`) સાથે ઉમેરાઈ જાય છે અને રોજ exact સમયે અવાજ + notification આવે છે:
            </p>
            <ol className="list-decimal pl-4 space-y-1 text-[var(--text-primary)]">
              <li>Open MY DAY OS in <strong>iPhone Safari</strong> → <strong>Alarms &amp; Water</strong>.</li>
              <li>Tap the blue button below → iPhone asks <strong>Add All Events</strong> → tap <strong>Add All</strong>.</li>
            </ol>
            <a
              href="/api/alarms/export.ics"
              download="mydayos-iphone-alarms.ics"
              className="glass-button-primary w-full py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 text-white"
            >
              <Download className="w-4 h-4" />
              <span>Add All Alarms &amp; Water Times to iPhone (.ICS)</span>
            </a>
          </div>

          <div className="p-3.5 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)] space-y-2">
            <div className="font-semibold text-[var(--text-primary)]">
              2. While MY DAY OS Is Open in iPhone Safari / PWA
            </div>
            <p className="text-[var(--text-secondary)] leading-relaxed">
              Tap once below so Safari unlocks sound chimes and allows notifications while open:
            </p>
            <button
              type="button"
              onClick={handleEnableAppAlerts}
              className="glass-button w-full py-2 px-3 rounded-xl font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>
                {notifPermission === 'granted' && audioReady
                  ? 'Sound & Notifications Active ✓'
                  : 'Enable App Sound & Notifications'}
              </span>
            </button>
          </div>

          <div className="p-3.5 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)] space-y-1.5">
            <div className="font-semibold text-[var(--text-primary)]">
              3. Need Loud Non-Stop Ringing to Wake Up? (Apple Shortcuts)
            </div>
            <p className="text-[var(--text-secondary)] leading-relaxed">
              For deep-sleep wake-up or continuous ring: open iPhone <strong>Shortcuts → Automation → + → Time of Day → Run Immediately</strong> and add <strong>Start Timer (1 sec)</strong> or add your morning slot in iPhone <strong>Clock</strong>.
            </p>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setIphoneSyncOpen(false)}
              className="glass-button px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </GlassModal>
    </div>
  );
};
