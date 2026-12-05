import type { Alarm } from '../types';

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getIntervalScheduleTimes(
  startTime: string,
  endTime: string,
  intervalMinutes: number
): string[] {
  const step = Math.max(15, intervalMinutes || 60);
  const start = timeToMinutes(startTime || '08:00');
  const end = timeToMinutes(endTime || '21:00');
  if (end < start) return [minutesToTime(start)];
  const times: string[] = [];
  for (let t = start; t <= end; t += step) {
    times.push(minutesToTime(t));
  }
  return times;
}

export function doesAlarmMatchDay(alarm: Alarm, dayOfWeek: number): boolean {
  if (!alarm.enabled) return false;
  switch (alarm.repeatMode) {
    case 'daily':
    case 'once':
    case 'interval':
      return true;
    case 'weekdays':
      return dayOfWeek >= 1 && dayOfWeek <= 5;
    case 'weekends':
      return dayOfWeek === 0 || dayOfWeek === 6;
    case 'selected_days':
      return alarm.selectedDays.includes(dayOfWeek);
    default:
      return true;
  }
}

export function shouldAlarmTriggerAt(
  alarm: Alarm,
  currentHHmm: string,
  dayOfWeek: number
): boolean {
  if (!doesAlarmMatchDay(alarm, dayOfWeek)) return false;
  if (alarm.repeatMode === 'interval') {
    const slots = getIntervalScheduleTimes(
      alarm.startTime,
      alarm.endTime,
      alarm.intervalMinutes
    );
    return slots.includes(currentHHmm);
  }
  return alarm.time === currentHHmm;
}

export interface NextAlarmOccurrence {
  alarm: Alarm;
  time: string;
  minutesUntil: number;
}

export function getNextUpcomingAlarm(
  alarms: Alarm[],
  nowHHmm: string,
  dayOfWeek: number
): NextAlarmOccurrence | null {
  const nowMin = timeToMinutes(nowHHmm);
  let best: NextAlarmOccurrence | null = null;

  for (const alarm of alarms) {
    if (!alarm.enabled) continue;
    const candidateTimes =
      alarm.repeatMode === 'interval'
        ? getIntervalScheduleTimes(alarm.startTime, alarm.endTime, alarm.intervalMinutes)
        : [alarm.time];

    for (const time of candidateTimes) {
      const targetMin = timeToMinutes(time);
      // Check today (if future or exact now) or tomorrow
      if (doesAlarmMatchDay(alarm, dayOfWeek) && targetMin >= nowMin) {
        const diff = targetMin - nowMin;
        if (!best || diff < best.minutesUntil) {
          best = { alarm, time, minutesUntil: diff };
        }
      } else {
        const tomorrowDay = (dayOfWeek + 1) % 7;
        if (doesAlarmMatchDay(alarm, tomorrowDay)) {
          const diff = 1440 - nowMin + targetMin;
          if (!best || diff < best.minutesUntil) {
            best = { alarm, time, minutesUntil: diff };
          }
        }
      }
    }
  }

  return best;
}

export function formatMinutesCountdown(minutesUntil: number): string {
  if (minutesUntil <= 0) return 'Now';
  const h = Math.floor(minutesUntil / 60);
  const m = minutesUntil % 60;
  if (h === 0) return `in ${m}m`;
  if (m === 0) return `in ${h}h`;
  return `in ${h}h ${m}m`;
}

/**
 * Validates, normalizes, deduplicates, and sorts HH:mm times chronologically.
 */
export function parseCustomTimeList(rawTimes: string[]): string[] {
  const valid = new Set<string>();
  for (const raw of rawTimes) {
    const trimmed = String(raw || '').trim();
    const match = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
    if (!match) continue;
    const h = Number(match[1]);
    const m = Number(match[2]);
    if (h < 0 || h > 23 || m < 0 || m > 59) continue;
    valid.add(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
  }
  return Array.from(valid).sort((a, b) => timeToMinutes(a) - timeToMinutes(b));
}

function escapeIcsText(value: string): string {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

const ICS_WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

function alarmToRrule(alarm: Alarm): string | null {
  switch (alarm.repeatMode) {
    case 'daily':
    case 'interval':
      return 'FREQ=DAILY';
    case 'weekdays':
      return 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR';
    case 'weekends':
      return 'FREQ=WEEKLY;BYDAY=SA,SU';
    case 'selected_days': {
      const days = [...new Set(alarm.selectedDays)]
        .filter((d) => d >= 0 && d <= 6)
        .sort((a, b) => a - b)
        .map((d) => ICS_WEEKDAYS[d]);
      return days.length > 0 ? `FREQ=WEEKLY;BYDAY=${days.join(',')}` : 'FREQ=DAILY';
    }
    case 'once':
    default:
      return null;
  }
}

/**
 * Builds an RFC 5545 .ics calendar containing native Apple/iOS VALARM triggers
 * so Water & Wake-Up alarms notify and chime automatically on iPhone Calendar.
 */
export function buildAlarmIcsCalendar(
  alarms: Alarm[],
  todayDate: string,
  timezone = 'Asia/Kolkata'
): string {
  const safeTz = timezone?.trim() || 'Asia/Kolkata';
  const ymd = (todayDate || '2026-01-01').replace(/-/g, '').slice(0, 8);
  const dtStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    "PRODID:-//MY DAY OS//Raa's Diary iPhone Alarms//EN",
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:MY DAY OS Alarms & Water`,
    `X-WR-TIMEZONE:${safeTz}`,
  ];

  for (const alarm of alarms) {
    if (!alarm.enabled) continue;
    const slots =
      alarm.repeatMode === 'interval'
        ? getIntervalScheduleTimes(alarm.startTime, alarm.endTime, alarm.intervalMinutes)
        : [alarm.time];
    const rrule = alarmToRrule(alarm);
    const prefix = alarm.alarmType === 'water' ? '💧 ' : alarm.alarmType === 'wakeup' ? '☀️ ' : '⏰ ';
    const summary = escapeIcsText(`${prefix}${alarm.title}`);
    const description = escapeIcsText(
      alarm.reminderNote || (alarm.alarmType === 'water' ? 'Drink 1 glass (250ml) of water.' : 'MY DAY OS Reminder')
    );

    slots.forEach((slotTime, idx) => {
      const startMin = timeToMinutes(slotTime);
      const startHhMm = minutesToTime(startMin).replace(':', '');
      const endHhMm = minutesToTime(startMin + 5).replace(':', '');
      const cleanId = `${alarm.id}_${idx}`.replace(/[^a-zA-Z0-9_-]/g, '');

      lines.push('BEGIN:VEVENT');
      lines.push(`UID:mydayos-alarm-${cleanId}@raasdiary`);
      lines.push(`DTSTAMP:${dtStamp}`);
      lines.push(`DTSTART;TZID=${safeTz}:${ymd}T${startHhMm}00`);
      lines.push(`DTEND;TZID=${safeTz}:${ymd}T${endHhMm}00`);
      if (rrule) lines.push(`RRULE:${rrule}`);
      lines.push(`SUMMARY:${summary}`);
      lines.push(`DESCRIPTION:${description}`);
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push(`DESCRIPTION:${summary}`);
      lines.push('TRIGGER:PT0S');
      lines.push('END:VALARM');
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:AUDIO');
      lines.push('TRIGGER:PT0S');
      lines.push('END:VALARM');
      lines.push('END:VEVENT');
    });
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
