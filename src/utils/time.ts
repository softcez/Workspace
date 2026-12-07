import { DailyLog, PlannerTask, ReminderItem } from '../types';

export function getDateKeyInTimezone(timeZone: string, date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map((n) => parseInt(n, 10));
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0));
  return utc.toISOString().slice(0, 10);
}

export function getDayOfWeekFromDateKey(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map((n) => parseInt(n, 10));
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay();
}

export function formatDisplayDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map((n) => parseInt(n, 10));
  const utc = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(utc);
}

export function formatShortBadgeDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map((n) => parseInt(n, 10));
  const utc = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const weekday = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long' })
    .format(utc)
    .toUpperCase();
  const monthDay = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
  })
    .format(utc)
    .toUpperCase();
  return `${weekday} · ${monthDay}`;
}

export function getLocalClockParts(timeZone: string, now: Date = new Date()): {
  hour24: number;
  minute: number;
  second: number;
  hour12Str: string;
  minuteStr: string;
  ampm: string;
  hhmm: string;
  greeting: string;
} {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(now);

    const rawHour = parseInt(parts.find((p) => p.type === 'hour')?.value ?? '12', 10);
    const hour24 = rawHour === 24 ? 0 : rawHour;
    const minute = parseInt(parts.find((p) => p.type === 'minute')?.value ?? '0', 10);
    const second = parseInt(parts.find((p) => p.type === 'second')?.value ?? '0', 10);

    const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
    const ampm = hour24 >= 12 ? 'PM' : 'AM';
    const minuteStr = String(minute).padStart(2, '0');
    const hhmm = `${String(hour24).padStart(2, '0')}:${minuteStr}`;

    let greeting = 'Good evening';
    if (hour24 >= 4 && hour24 < 12) greeting = 'Good morning';
    else if (hour24 >= 12 && hour24 < 17) greeting = 'Good afternoon';

    return {
      hour24,
      minute,
      second,
      hour12Str: String(hour12),
      minuteStr,
      ampm,
      hhmm,
      greeting,
    };
  } catch {
    return {
      hour24: 9,
      minute: 0,
      second: 0,
      hour12Str: '9',
      minuteStr: '00',
      ampm: 'AM',
      hhmm: '09:00',
      greeting: 'Good morning',
    };
  }
}

function parseHHMMToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = parseInt(hStr ?? '0', 10);
  const m = parseInt(mStr ?? '0', 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function computeTimeRemaining(
  wakeTime: string,
  bedTime: string,
  timeZone: string,
  now: Date = new Date()
): {
  remainingLabel: string;
  progressPercent: number;
  isPastBedtime: boolean;
  isBeforeWake: boolean;
} {
  const { hour24, minute } = getLocalClockParts(timeZone, now);
  const nowMin = hour24 * 60 + minute;
  const wakeMin = parseHHMMToMinutes(wakeTime || '07:00');
  let bedMin = parseHHMMToMinutes(bedTime || '23:30');

  if (bedMin <= wakeMin) {
    bedMin += 24 * 60;
  }

  let adjustedNow = nowMin;
  if (nowMin < wakeMin && bedMin > 24 * 60 && nowMin <= bedMin - 24 * 60) {
    adjustedNow += 24 * 60;
  }

  const totalAwake = Math.max(60, bedMin - wakeMin);
  if (adjustedNow >= bedMin) {
    return {
      remainingLabel: `0m left before ${bedTime}`,
      progressPercent: 100,
      isPastBedtime: true,
      isBeforeWake: false,
    };
  }
  if (adjustedNow < wakeMin) {
    const mins = bedMin - adjustedNow;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return {
      remainingLabel: `${h}h ${m}m until ${bedTime}`,
      progressPercent: 0,
      isPastBedtime: false,
      isBeforeWake: true,
    };
  }

  const elapsed = adjustedNow - wakeMin;
  const remaining = bedMin - adjustedNow;
  const h = Math.floor(remaining / 60);
  const m = remaining % 60;
  const pct = Math.min(100, Math.max(0, Math.round((elapsed / totalAwake) * 100)));

  return {
    remainingLabel:
      h > 0
        ? `${h}h ${m}m of awake time left before ${bedTime}`
        : `${m}m of awake time left before ${bedTime}`,
    progressPercent: pct,
    isPastBedtime: false,
    isBeforeWake: false,
  };
}

export function isTaskScheduledForDate(task: PlannerTask, viewDateKey: string, todayKey: string): boolean {
  if (task.recurrence === 'once') {
    if (task.completed) {
      return task.completedDate === viewDateKey;
    }
    if (!task.dueDate) {
      return viewDateKey === todayKey;
    }
    if (viewDateKey === todayKey) {
      // Unfinished tasks from earlier dates stay visible on Today until completed or rescheduled
      return task.dueDate <= todayKey;
    }
    return task.dueDate === viewDateKey;
  }

  // Recurring tasks
  if (task.dueDate && viewDateKey < task.dueDate) {
    return false;
  }
  const dow = getDayOfWeekFromDateKey(viewDateKey);
  if (task.recurrence === 'daily') return true;
  if (task.recurrence === 'weekdays') return dow >= 1 && dow <= 5;
  if (task.recurrence === 'custom') return task.customDays.includes(dow);
  return false;
}

export function isTaskCompletedOnDate(task: PlannerTask, dailyLog?: DailyLog | null): boolean {
  if (task.recurrence === 'once') {
    return task.completed;
  }
  return Boolean(dailyLog?.completedRecurringTaskIds?.includes(task.id));
}

export function isReminderDueOnDate(reminder: ReminderItem, dateKey: string): boolean {
  if (dateKey < reminder.dateKey) return false;
  if (reminder.recurrence === 'once') {
    return reminder.dateKey === dateKey;
  }
  if (reminder.recurrence === 'daily') return true;
  if (reminder.recurrence === 'weekly') {
    return getDayOfWeekFromDateKey(reminder.dateKey) === getDayOfWeekFromDateKey(dateKey);
  }
  if (reminder.recurrence === 'monthly') {
    return reminder.dateKey.slice(8, 10) === dateKey.slice(8, 10);
  }
  return false;
}

export function isReminderCompletedOnDate(reminder: ReminderItem, dateKey: string): boolean {
  if (reminder.recurrence === 'once') {
    return reminder.completed;
  }
  return reminder.completedDates.includes(dateKey);
}

export function formatRelativeTimestamp(iso?: string): string {
  if (!iso) return 'Not yet refreshed';
  try {
    const date = new Date(iso);
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch {
    return 'Refreshed';
  }
}

export function formatDurationBadge(minutes: number): string {
  if (!minutes || minutes <= 0) return '';
  if (minutes >= 60 && minutes % 60 === 0) return `${minutes / 60}h`;
  return `${minutes} min`;
}
