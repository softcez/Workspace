import React, { useState } from 'react';
import {
  ArrowUpRight,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Edit3,
  Feather,
  Minus,
  Plus,
  Repeat,
  Star,
  Trash2,
} from 'lucide-react';
import {
  BrainDumpNote,
  DailyLog,
  MoodLevel,
  PlannerTask,
  PriorityLevel,
  ProjectTask,
  RecurrenceType,
  ReminderItem,
  RoutineItem,
  RoutinePeriod,
  UserProfile,
} from '../types';
import {
  formatDurationBadge,
  isReminderCompletedOnDate,
  isReminderDueOnDate,
  isTaskCompletedOnDate,
  isTaskScheduledForDate,
} from '../utils/time';

interface PlannerColumnProps {
  profile: UserProfile;
  viewDateKey: string;
  todayKey: string;
  tasks: PlannerTask[];
  plannerProjectTasks?: ProjectTask[];
  routines: RoutineItem[];
  dailyLog: DailyLog | null;
  reminders: ReminderItem[];
  notes: BrainDumpNote[];
  onAddTask: (input: {
    title: string;
    priority?: PriorityLevel;
    estimatedMinutes?: number;
    dueDate?: string;
    isTop3?: boolean;
    recurrence?: RecurrenceType;
    customDays?: number[];
  }) => Promise<string | null>;
  onUpdateTask: (taskId: string, updates: Partial<PlannerTask>) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onRequestToggleTask: (task: PlannerTask) => void;
  onToggleRoutine: (routine: RoutineItem) => Promise<void>;
  onAddRoutine: (period: RoutinePeriod, title: string, time: string) => Promise<void>;
  onUpdateRoutine: (
    id: string,
    updates: Partial<Pick<RoutineItem, 'title' | 'time' | 'period'>>
  ) => Promise<void>;
  onDeleteRoutine: (id: string) => Promise<void>;
  onUpdateCheckIn: (
    updates: Partial<
      Pick<DailyLog, 'sleepHours' | 'mood' | 'energy' | 'lowEnergyMode' | 'medsStatus'>
    >
  ) => Promise<void>;
  onAddReminder: (
    title: string,
    dateKey: string,
    recurrence: ReminderItem['recurrence']
  ) => Promise<void>;
  onToggleReminder: (reminder: ReminderItem, dateKey: string) => Promise<void>;
  onDeleteReminder: (id: string) => Promise<void>;
  onAddNote: (content: string) => Promise<void>;
  onUpdateNote: (id: string, content: string) => Promise<void>;
  onDeleteNote: (id: string) => Promise<void>;
  onConvertNoteToTask: (note: BrainDumpNote) => Promise<void>;
  onStartFocusTask: (task: PlannerTask) => void;
  onToggleProjectTask?: (task: ProjectTask) => Promise<void>;
  onUpdateProjectTask?: (taskId: string, updates: Partial<ProjectTask>) => Promise<void>;
  onOpenProject?: (projectId: string) => void;
  onStartFocusProjectTask?: (task: ProjectTask) => void;
}

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MOODS: Array<{ id: MoodLevel; label: string; emoji: string }> = [
  { id: 'rough', label: 'Rough', emoji: '😣' },
  { id: 'low', label: 'Low', emoji: '😔' },
  { id: 'okay', label: 'Okay', emoji: '😐' },
  { id: 'good', label: 'Good', emoji: '🙂' },
  { id: 'great', label: 'Great', emoji: '😊' },
];

const CARD_CLASS =
  'rounded-2xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] p-5 shadow-[0_1px_3px_rgba(35,39,45,0.04)] dark:shadow-none';
const INPUT_CLASS =
  'rounded-xl border border-[#D4D8DD] dark:border-[#373E49] bg-[#FFFFFF] dark:bg-[#15181C] text-[#23272D] dark:text-[#ECEFF2] placeholder:text-[#5A626D]/70 focus:outline-none focus:border-[#30465A] focus:ring-2 focus:ring-[#30465A]/20';
const PRIMARY_BTN_CLASS =
  'bg-[#30465A] text-white border border-[#30465A] hover:bg-[#253747] dark:bg-[#496987] dark:border-[#496987] dark:hover:bg-[#3B5771] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]';

export const PlannerColumn: React.FC<PlannerColumnProps> = ({
  profile,
  viewDateKey,
  todayKey,
  tasks,
  plannerProjectTasks = [],
  routines,
  dailyLog,
  reminders,
  notes,
  onAddTask,
  onUpdateTask,
  onDeleteTask,
  onRequestToggleTask,
  onToggleRoutine,
  onAddRoutine,
  onUpdateRoutine,
  onDeleteRoutine,
  onUpdateCheckIn,
  onAddReminder,
  onToggleReminder,
  onDeleteReminder,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
  onConvertNoteToTask,
  onStartFocusTask,
  onToggleProjectTask,
  onUpdateProjectTask,
  onOpenProject,
  onStartFocusProjectTask,
}) => {
  const hidden = new Set(profile.hiddenSections ?? []);
  const lowEnergyMode = Boolean(dailyLog?.lowEnergyMode);

  // Task creation state (Top 3 & To-do list)
  const [top3Input, setTop3Input] = useState('');
  const [top3Priority, setTop3Priority] = useState<PriorityLevel>('high');
  const [top3Duration, setTop3Duration] = useState(25);

  const [todoInput, setTodoInput] = useState('');
  const [todoPriority, setTodoPriority] = useState<PriorityLevel>('medium');
  const [todoDuration, setTodoDuration] = useState(25);
  const [todoRecurrence, setTodoRecurrence] = useState<RecurrenceType>('once');
  const [todoCustomDays, setTodoCustomDays] = useState<number[]>([1, 3, 5]);
  const [todoDueDate, setTodoDueDate] = useState(viewDateKey);

  // Task inline editing
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDueDate, setEditDueDate] = useState('');
  const [editPriority, setEditPriority] = useState<PriorityLevel>('medium');
  const [editMinutes, setEditMinutes] = useState(25);

  // Routines state
  const [routineTab, setRoutineTab] = useState<RoutinePeriod>('morning');
  const [editingRoutines, setEditingRoutines] = useState(false);
  const [newRoutineTitle, setNewRoutineTitle] = useState('');
  const [newRoutineTime, setNewRoutineTime] = useState('');

  // Reminders state
  const [showUpcomingReminders, setShowUpcomingReminders] = useState(false);
  const [reminderTitle, setReminderTitle] = useState('');
  const [reminderDate, setReminderDate] = useState(viewDateKey);
  const [reminderRecurrence, setReminderRecurrence] =
    useState<ReminderItem['recurrence']>('once');

  // Brain dump state
  const [noteInput, setNoteInput] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState('');

  // Partition tasks visible on viewDateKey (personal + single-record project tasks shown in planner)
  const visibleTasks = tasks.filter((t) => isTaskScheduledForDate(t, viewDateKey, todayKey));
  const visibleProjectTasks = plannerProjectTasks.filter((pt) => {
    if (!pt.showInPlanner && !pt.isTop3) return false;
    if (pt.completed) return pt.completedDate === viewDateKey;
    if (!pt.dueDate) return viewDateKey === todayKey || pt.isTop3;
    if (viewDateKey === todayKey) return pt.dueDate <= todayKey || pt.isTop3;
    return pt.dueDate === viewDateKey || (pt.isTop3 && pt.top3Date === viewDateKey);
  });

  const personalTop3 = visibleTasks.filter(
    (t) => t.isTop3 && (!t.top3Date || t.top3Date === viewDateKey || !t.completed)
  );
  const projectTop3 = visibleProjectTasks.filter(
    (pt) => pt.isTop3 && (!pt.top3Date || pt.top3Date === viewDateKey || !pt.completed)
  );
  const top3CombinedCount = Math.min(3, personalTop3.length + projectTop3.length);
  const remainingTop3Slots = Math.max(0, 3 - top3CombinedCount);

  const top3PersonalSlice = personalTop3.slice(0, 3);
  const top3ProjectSlice = projectTop3.slice(0, Math.max(0, 3 - top3PersonalSlice.length));
  const top3Ids = new Set(top3PersonalSlice.map((t) => t.id));
  const top3ProjectIds = new Set(top3ProjectSlice.map((pt) => pt.id));

  const todoTasks = visibleTasks
    .filter((t) => !top3Ids.has(t.id))
    .sort((a, b) => {
      const aDone = isTaskCompletedOnDate(a, dailyLog);
      const bDone = isTaskCompletedOnDate(b, dailyLog);
      if (aDone !== bDone) return aDone ? 1 : -1;
      const rank: Record<PriorityLevel, number> = { high: 0, medium: 1, low: 2, none: 3 };
      return rank[a.priority] - rank[b.priority];
    });
  const todoProjectTasks = visibleProjectTasks
    .filter((pt) => !top3ProjectIds.has(pt.id))
    .sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      const rank: Record<PriorityLevel, number> = { high: 0, medium: 1, low: 2, none: 3 };
      return rank[a.priority] - rank[b.priority];
    });

  const top3DoneCount =
    top3PersonalSlice.filter((t) => isTaskCompletedOnDate(t, dailyLog)).length +
    top3ProjectSlice.filter((pt) => pt.completed).length;
  const top3TotalCount = top3PersonalSlice.length + top3ProjectSlice.length;
  const todoDoneCount =
    todoTasks.filter((t) => isTaskCompletedOnDate(t, dailyLog)).length +
    todoProjectTasks.filter((pt) => pt.completed).length;
  const todoTotalCount = todoTasks.length + todoProjectTasks.length;

  // Routines for current tab
  const tabRoutines = routines.filter((r) => r.period === routineTab);
  const completedRoutineSet = new Set(dailyLog?.completedRoutineIds ?? []);
  const tabRoutinesDone = tabRoutines.filter((r) => completedRoutineSet.has(r.id)).length;

  // Reminders separated into Today vs Upcoming
  const todayReminders = reminders.filter((r) => isReminderDueOnDate(r, viewDateKey));
  const upcomingReminders = reminders
    .filter((r) => !isReminderDueOnDate(r, viewDateKey) && r.dateKey > viewDateKey && !r.completed)
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

  const startEditTask = (t: PlannerTask) => {
    setEditingTaskId(t.id);
    setEditTitle(t.title);
    setEditDueDate(t.dueDate || viewDateKey);
    setEditPriority(t.priority);
    setEditMinutes(t.estimatedMinutes || 25);
  };

  const saveEditTask = async (t: PlannerTask) => {
    if (!editTitle.trim()) return;
    await onUpdateTask(t.id, {
      title: editTitle.trim(),
      dueDate: editDueDate,
      priority: editPriority,
      estimatedMinutes: editMinutes,
    });
    setEditingTaskId(null);
  };

  const toggleCustomDay = (dow: number) => {
    setTodoCustomDays((prev) =>
      prev.includes(dow) ? prev.filter((d) => d !== dow) : [...prev, dow].sort()
    );
  };

  return (
    <section className="space-y-5" aria-label="Daily planner">
      {lowEnergyMode && (
        <div className="rounded-2xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#EEF2F5] dark:bg-[#252A32] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
            <span className="font-semibold text-[#23272D] dark:text-[#ECEFF2]">
              Low-energy mode is on.
            </span>{' '}
            Your Top 3 essentials stay highlighted and secondary cards are softened without changing
            or deleting any tasks.
          </div>
          <button
            type="button"
            onClick={() => void onUpdateCheckIn({ lowEnergyMode: false })}
            className="text-xs font-medium text-[#30465A] dark:text-[#9DB6CE] hover:underline whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A] rounded px-1"
          >
            Turn off
          </button>
        </div>
      )}

      {/* Two-Column Daily Planner Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* LEFT COLUMN: Check-in, Daily Routines, Reminders */}
        <div className="space-y-5">
          {/* CHECK-IN (Optional) */}
          {!hidden.has('checkIn') && (
            <div className={`${CARD_CLASS} space-y-4`}>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold tracking-tight text-[#23272D] dark:text-[#ECEFF2]">
                  Check-in
                </h2>
                <span className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                  Saved for {viewDateKey}
                </span>
              </div>

              <div className="space-y-3.5 text-sm">
                {/* Sleep */}
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium uppercase tracking-wide text-[#5A626D] dark:text-[#A3ACB8]">
                    Sleep
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Decrease sleep hours"
                      onClick={() =>
                        void onUpdateCheckIn({
                          sleepHours: Math.max(0, (dailyLog?.sleepHours ?? 7.5) - 0.5),
                        })
                      }
                      className="w-7 h-7 rounded-lg border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#15181C] flex items-center justify-center text-[#23272D] dark:text-[#ECEFF2] hover:border-[#30465A] hover:bg-[#EEF2F5] dark:hover:bg-[#252A32] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-14 text-center font-mono-tabular text-sm font-medium text-[#23272D] dark:text-[#ECEFF2]">
                      {(dailyLog?.sleepHours ?? 7.5).toFixed(1)} h
                    </span>
                    <button
                      type="button"
                      aria-label="Increase sleep hours"
                      onClick={() =>
                        void onUpdateCheckIn({
                          sleepHours: Math.min(24, (dailyLog?.sleepHours ?? 7.5) + 0.5),
                        })
                      }
                      className="w-7 h-7 rounded-lg border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#15181C] flex items-center justify-center text-[#23272D] dark:text-[#ECEFF2] hover:border-[#30465A] hover:bg-[#EEF2F5] dark:hover:bg-[#252A32] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Mood */}
                <div className="space-y-1.5">
                  <span className="text-xs font-medium uppercase tracking-wide text-[#5A626D] dark:text-[#A3ACB8]">
                    Mood
                  </span>
                  <div className="grid grid-cols-5 gap-1.5">
                    {MOODS.map((m) => {
                      const active = dailyLog?.mood === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => void onUpdateCheckIn({ mood: active ? '' : m.id })}
                          className={`py-2 rounded-xl border text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A] ${
                            active
                              ? 'border-[#30465A] bg-[#EEF2F5] dark:border-[#496987] dark:bg-[#252A32]'
                              : 'border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#15181C] hover:border-[#30465A]/60 hover:bg-[#F7F6F2] dark:hover:bg-[#252A32]'
                          }`}
                        >
                          <div className="text-lg leading-none">{m.emoji}</div>
                          <div
                            className={`text-[11px] mt-1 ${
                              active
                                ? 'text-[#30465A] dark:text-[#9DB6CE] font-semibold'
                                : 'text-[#5A626D] dark:text-[#A3ACB8]'
                            }`}
                          >
                            {m.label}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Energy */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium uppercase tracking-wide text-[#5A626D] dark:text-[#A3ACB8]">
                      Energy
                    </span>
                    <span className="font-mono-tabular font-medium text-[#23272D] dark:text-[#ECEFF2]">
                      {dailyLog?.energy ?? 70}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={dailyLog?.energy ?? 70}
                    onChange={(e) => void onUpdateCheckIn({ energy: Number(e.target.value) })}
                    aria-label="Energy level"
                    className="w-full accent-[#30465A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A] rounded"
                  />
                  <div className="flex items-center justify-between text-[11px] text-[#5A626D] dark:text-[#A3ACB8]">
                    <span>40% or less turns on low-energy mode</span>
                    <button
                      type="button"
                      onClick={() => void onUpdateCheckIn({ lowEnergyMode: !lowEnergyMode })}
                      className="font-medium text-[#30465A] dark:text-[#9DB6CE] hover:text-[#253747] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A] rounded px-1"
                    >
                      {lowEnergyMode ? 'Exit low-energy' : 'Low-energy mode'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* DAILY ROUTINES */}
          <div className={`${CARD_CLASS} space-y-4 transition-opacity ${lowEnergyMode ? 'opacity-75' : ''}`}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold tracking-tight text-[#23272D] dark:text-[#ECEFF2]">
                Daily routines
              </h2>
              <span className="text-xs text-[#5A626D] dark:text-[#A3ACB8] tabular-nums">
                {tabRoutinesDone} of {tabRoutines.length}
              </span>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F7F6F2] dark:bg-[#15181C] border border-[#E1E4E7] dark:border-[#2D333C]">
              {(['morning', 'workday', 'evening'] as RoutinePeriod[]).map((period) => (
                <button
                  key={period}
                  type="button"
                  onClick={() => setRoutineTab(period)}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A] ${
                    routineTab === period
                      ? 'bg-[#30465A] dark:bg-[#496987] text-white'
                      : 'text-[#5A626D] dark:text-[#A3ACB8] hover:text-[#23272D] dark:hover:text-[#ECEFF2]'
                  }`}
                >
                  {period}
                </button>
              ))}
            </div>

            <ul className="space-y-1.5">
              {tabRoutines.map((r) => {
                const checked = completedRoutineSet.has(r.id);
                return (
                  <li
                    key={r.id}
                    className="flex items-center justify-between gap-2.5 py-1.5 px-2 rounded-xl hover:bg-[#F7F6F2] dark:hover:bg-[#252A32] transition-colors"
                  >
                    {editingRoutines ? (
                      <div className="flex-1 flex items-center gap-2">
                        <input
                          type="text"
                          defaultValue={r.time}
                          placeholder="09:00"
                          onBlur={(e) => {
                            if (e.target.value !== r.time) {
                              void onUpdateRoutine(r.id, { time: e.target.value });
                            }
                          }}
                          className={`w-20 px-2 py-1 text-xs font-mono-tabular ${INPUT_CLASS}`}
                        />
                        <input
                          type="text"
                          defaultValue={r.title}
                          onBlur={(e) => {
                            if (e.target.value.trim() && e.target.value !== r.title) {
                              void onUpdateRoutine(r.id, { title: e.target.value });
                            }
                          }}
                          className={`flex-1 px-2.5 py-1 text-xs ${INPUT_CLASS}`}
                        />
                        <button
                          type="button"
                          onClick={() => void onDeleteRoutine(r.id)}
                          aria-label={`Delete ${r.title}`}
                          className="p-1 text-[#5A626D] hover:text-[#B91C1C] dark:hover:text-[#F87171] rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void onToggleRoutine(r)}
                        className="flex-1 flex items-center gap-3 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                      >
                        <span
                          className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                            checked
                              ? 'bg-[#30465A] border-[#30465A] dark:bg-[#496987] dark:border-[#496987] text-white'
                              : 'border-[#30465A]/50 bg-[#FFFFFF] dark:bg-[#1D2127]'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                        {r.time && (
                          <span className="font-mono-tabular text-xs font-medium text-[#30465A] dark:text-[#9DB6CE] w-14 shrink-0">
                            {r.time}
                          </span>
                        )}
                        <span
                          className={`text-sm ${
                            checked
                              ? 'line-through text-[#5A626D] dark:text-[#6E7785]'
                              : 'text-[#23272D] dark:text-[#ECEFF2]'
                          }`}
                        >
                          {r.title}
                        </span>
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>

            {editingRoutines && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newRoutineTitle.trim()) return;
                  await onAddRoutine(routineTab, newRoutineTitle, newRoutineTime);
                  setNewRoutineTitle('');
                  setNewRoutineTime('');
                }}
                className="flex gap-2 pt-2 border-t border-[#E1E4E7] dark:border-[#2D333C]"
              >
                <input
                  type="text"
                  value={newRoutineTime}
                  onChange={(e) => setNewRoutineTime(e.target.value)}
                  placeholder="Time"
                  maxLength={16}
                  className={`w-20 px-2.5 py-1.5 text-xs ${INPUT_CLASS}`}
                />
                <input
                  type="text"
                  value={newRoutineTitle}
                  onChange={(e) => setNewRoutineTitle(e.target.value)}
                  placeholder={`Add ${routineTab} item`}
                  maxLength={200}
                  className={`flex-1 px-3 py-1.5 text-xs ${INPUT_CLASS}`}
                />
                <button
                  type="submit"
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium ${PRIMARY_BTN_CLASS}`}
                >
                  Add
                </button>
              </form>
            )}

            <div className="flex items-center justify-between text-xs text-[#5A626D] dark:text-[#A3ACB8] pt-1">
              <span>Ticks reset each day · History preserved by date</span>
              <button
                type="button"
                onClick={() => setEditingRoutines((v) => !v)}
                className="px-2.5 py-1 rounded-lg border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#1D2127] hover:border-[#30465A] hover:bg-[#EEF2F5] dark:hover:bg-[#252A32] text-[#23272D] dark:text-[#ECEFF2] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
              >
                {editingRoutines ? 'Done editing' : 'Edit routine'}
              </button>
            </div>
          </div>

          {/* REMINDERS (Optional) */}
          {!hidden.has('reminders') && (
            <div className={`${CARD_CLASS} space-y-3 transition-opacity ${lowEnergyMode ? 'opacity-70' : ''}`}>
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[#30465A] dark:text-[#9DB6CE]" />
                <h2 className="text-lg font-semibold tracking-tight text-[#23272D] dark:text-[#ECEFF2]">
                  Reminders
                </h2>
              </div>

              {todayReminders.length === 0 ? (
                <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                  Nothing due today. Your mind can rest on this one.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {todayReminders.map((r) => {
                    const done = isReminderCompletedOnDate(r, viewDateKey);
                    return (
                      <li key={r.id} className="flex items-center justify-between gap-2 text-sm">
                        <button
                          type="button"
                          onClick={() => void onToggleReminder(r, viewDateKey)}
                          className="flex items-center gap-2.5 text-left min-w-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                        >
                          <span
                            className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                              done
                                ? 'bg-[#30465A] border-[#30465A] dark:bg-[#496987] dark:border-[#496987] text-white'
                                : 'border-[#30465A]/50 bg-[#FFFFFF] dark:bg-[#1D2127]'
                            }`}
                          >
                            {done && <Check className="w-3 h-3" />}
                          </span>
                          <span
                            className={
                              done
                                ? 'line-through text-[#5A626D] dark:text-[#6E7785]'
                                : 'text-[#23272D] dark:text-[#ECEFF2]'
                            }
                          >
                            {r.title}
                          </span>
                          {r.recurrence !== 'once' && (
                            <span className="text-[11px] text-[#5A626D] dark:text-[#A3ACB8]">
                              · {r.recurrence}
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteReminder(r.id)}
                          className="p-1 text-[#5A626D] hover:text-[#B91C1C] dark:hover:text-[#F87171] rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {upcomingReminders.length > 0 && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowUpcomingReminders((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#30465A] dark:text-[#9DB6CE] hover:text-[#253747] rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                  >
                    {showUpcomingReminders ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                    <span>Coming up: {upcomingReminders.length} more</span>
                  </button>
                  {showUpcomingReminders && (
                    <ul className="mt-2 space-y-1.5 pl-4 border-l border-[#E1E4E7] dark:border-[#2D333C]">
                      {upcomingReminders.map((r) => (
                        <li
                          key={r.id}
                          className="flex items-center justify-between gap-2 text-xs text-[#5A626D] dark:text-[#A3ACB8]"
                        >
                          <span>
                            {r.title} · <span className="font-mono-tabular">{r.dateKey}</span>
                            {r.recurrence !== 'once' ? ` (${r.recurrence})` : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => void onDeleteReminder(r.id)}
                            className="p-1 hover:text-[#B91C1C] dark:hover:text-[#F87171] rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!reminderTitle.trim()) return;
                  await onAddReminder(reminderTitle, reminderDate || viewDateKey, reminderRecurrence);
                  setReminderTitle('');
                }}
                className="flex flex-wrap gap-2 pt-2 border-t border-[#E1E4E7] dark:border-[#2D333C]"
              >
                <input
                  type="text"
                  value={reminderTitle}
                  onChange={(e) => setReminderTitle(e.target.value)}
                  placeholder="Add reminder (e.g. Pay rent)"
                  maxLength={200}
                  className={`flex-1 min-w-[140px] px-3 py-1.5 text-xs ${INPUT_CLASS}`}
                />
                <input
                  type="date"
                  value={reminderDate}
                  onChange={(e) => setReminderDate(e.target.value)}
                  className={`px-2.5 py-1.5 text-xs ${INPUT_CLASS}`}
                />
                <select
                  value={reminderRecurrence}
                  onChange={(e) =>
                    setReminderRecurrence(e.target.value as ReminderItem['recurrence'])
                  }
                  className={`px-2.5 py-1.5 text-xs ${INPUT_CLASS}`}
                >
                  <option value="once">Once</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
                <button
                  type="submit"
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-medium ${PRIMARY_BTN_CLASS}`}
                >
                  Add
                </button>
              </form>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Top 3, To-do list, Brain dump */}
        <div className="space-y-5">
          {/* TOP 3 */}
          <div className={`${CARD_CLASS} space-y-4`}>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-[#23272D] dark:text-[#ECEFF2]">
                  Top 3
                </h2>
                <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                  Top priorities today · shared with your to-do list &amp; client workspaces
                </p>
              </div>
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8] tabular-nums">
                {top3DoneCount} of {top3TotalCount} done
              </span>
            </div>

            {top3TotalCount > 0 && (
              <ul className="space-y-2">
                {top3ProjectSlice.map((pt) => (
                  <li
                    key={pt.id}
                    className="rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] px-3.5 py-2.5"
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => onToggleProjectTask && void onToggleProjectTask(pt)}
                          aria-label={`Mark ${pt.title} as ${pt.completed ? 'incomplete' : 'complete'}`}
                          className={`mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A] ${
                            pt.completed
                              ? 'bg-[#30465A] border-[#30465A] dark:bg-[#496987] dark:border-[#496987] text-white'
                              : 'border-[#30465A]/50 bg-[#FFFFFF] dark:bg-[#1D2127] hover:border-[#30465A]'
                          }`}
                        >
                          {pt.completed && <Check className="w-3 h-3" />}
                        </button>
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-medium leading-snug ${
                              pt.completed
                                ? 'line-through text-[#5A626D] dark:text-[#6E7785]'
                                : 'text-[#23272D] dark:text-[#ECEFF2]'
                            }`}
                          >
                            {pt.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#5A626D] dark:text-[#A3ACB8] flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenProject?.(pt.projectId)}
                              className="px-1.5 py-0.5 rounded bg-[#EEF2F5] dark:bg-[#1D2127] text-[#23272D] dark:text-[#9DB6CE] font-medium hover:underline"
                            >
                              {pt.projectName}
                            </button>
                            {pt.priority !== 'none' && (
                              <span
                                className={`font-semibold capitalize ${
                                  pt.priority === 'high'
                                    ? 'text-[#B91C1C] dark:text-[#F87171]'
                                    : 'text-[#30465A] dark:text-[#9DB6CE]'
                                }`}
                              >
                                {pt.priority}
                              </span>
                            )}
                            {pt.estimatedMinutes > 0 && `· ${formatDurationBadge(pt.estimatedMinutes)}`}
                            {pt.dueDate && `· Due ${pt.dueDate}`}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {!pt.completed && onStartFocusProjectTask && (
                          <button
                            type="button"
                            onClick={() => onStartFocusProjectTask(pt)}
                            title="Focus on this task"
                            className="p-1.5 rounded-lg text-[#5A626D] hover:text-[#30465A] dark:hover:text-[#9DB6CE] hover:bg-[#EEF2F5] dark:hover:bg-[#1D2127] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                          >
                            <Clock className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {onUpdateProjectTask && (
                          <button
                            type="button"
                            onClick={() =>
                              void onUpdateProjectTask(pt.id, {
                                isTop3: false,
                                top3Order: 0,
                                top3Date: '',
                              })
                            }
                            title="Move out of Top 3"
                            className="px-1.5 py-1 rounded-lg text-[11px] font-medium text-[#5A626D] hover:text-[#23272D] dark:hover:text-[#ECEFF2] hover:bg-[#EEF2F5] dark:hover:bg-[#1D2127] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                          >
                            Move
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
                {top3PersonalSlice.map((task) => {
                  const done = isTaskCompletedOnDate(task, dailyLog);
                  const isEditing = editingTaskId === task.id;
                  return (
                    <li
                      key={task.id}
                      className="rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] px-3.5 py-2.5"
                    >
                      {isEditing ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className={`w-full px-2.5 py-1.5 text-sm ${INPUT_CLASS}`}
                          />
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <select
                              value={editPriority}
                              onChange={(e) => setEditPriority(e.target.value as PriorityLevel)}
                              className={`px-2 py-1 ${INPUT_CLASS}`}
                            >
                              <option value="high">High</option>
                              <option value="medium">Medium</option>
                              <option value="low">Low</option>
                              <option value="none">No priority</option>
                            </select>
                            <input
                              type="number"
                              min={0}
                              max={480}
                              value={editMinutes}
                              onChange={(e) => setEditMinutes(Number(e.target.value))}
                              className={`w-20 px-2 py-1 tabular-nums ${INPUT_CLASS}`}
                            />
                            <span className="text-[#5A626D] dark:text-[#A3ACB8]">min</span>
                            <input
                              type="date"
                              value={editDueDate}
                              onChange={(e) => setEditDueDate(e.target.value)}
                              className={`px-2 py-1 ${INPUT_CLASS}`}
                            />
                            <button
                              type="button"
                              onClick={() => void saveEditTask(task)}
                              className={`px-2.5 py-1 rounded-lg font-medium ${PRIMARY_BTN_CLASS}`}
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingTaskId(null)}
                              className="px-2 py-1 text-[#5A626D] hover:text-[#23272D] dark:hover:text-[#ECEFF2] rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => onRequestToggleTask(task)}
                              aria-label={`Mark ${task.title} as ${done ? 'incomplete' : 'complete'}`}
                              className={`mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A] ${
                                done
                                  ? 'bg-[#30465A] border-[#30465A] dark:bg-[#496987] dark:border-[#496987] text-white'
                                  : 'border-[#30465A]/50 bg-[#FFFFFF] dark:bg-[#1D2127] hover:border-[#30465A]'
                              }`}
                            >
                              {done && <Check className="w-3 h-3" />}
                            </button>
                            <div className="min-w-0">
                              <p
                                className={`text-sm font-medium leading-snug ${
                                  done
                                    ? 'line-through text-[#5A626D] dark:text-[#6E7785]'
                                    : 'text-[#23272D] dark:text-[#ECEFF2]'
                                }`}
                              >
                                {task.title}
                              </p>
                              <p className="mt-0.5 text-[11px] text-[#5A626D] dark:text-[#A3ACB8]">
                                {task.priority !== 'none' && (
                                  <span
                                    className={`font-semibold capitalize ${
                                      task.priority === 'high'
                                        ? 'text-[#B91C1C] dark:text-[#F87171]'
                                        : 'text-[#30465A] dark:text-[#9DB6CE]'
                                    }`}
                                  >
                                    {task.priority}
                                  </span>
                                )}
                                {task.estimatedMinutes > 0 && ` · ${formatDurationBadge(task.estimatedMinutes)}`}
                                {task.recurrence !== 'once' && ` · ${task.recurrence}`}
                                {task.dueDate && task.dueDate < todayKey && !done && (
                                  <span className="text-[#B91C1C] dark:text-[#F87171]">
                                    {' '}
                                    · Carried over ({task.dueDate})
                                  </span>
                                )}
                                {task.externalSource === 'google_tasks' && (
                                  <span>
                                    {' '}
                                    · {task.externalSynced ? 'Synced to Google Tasks' : 'Dashboard only'}
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {!done && (
                              <button
                                type="button"
                                onClick={() => onStartFocusTask(task)}
                                title="Focus on this task"
                                className="p-1.5 rounded-lg text-[#5A626D] hover:text-[#30465A] dark:hover:text-[#9DB6CE] hover:bg-[#EEF2F5] dark:hover:bg-[#1D2127] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                              >
                                <Clock className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => startEditTask(task)}
                              title="Edit or reschedule"
                              className="p-1.5 rounded-lg text-[#5A626D] hover:text-[#23272D] dark:hover:text-[#ECEFF2] hover:bg-[#EEF2F5] dark:hover:bg-[#1D2127] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void onUpdateTask(task.id, { isTop3: false, top3Order: 0, top3Date: '' })
                              }
                              title="Move back to to-do list"
                              className="px-1.5 py-1 rounded-lg text-[11px] font-medium text-[#5A626D] hover:text-[#23272D] dark:hover:text-[#ECEFF2] hover:bg-[#EEF2F5] dark:hover:bg-[#1D2127] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                            >
                              Move
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {top3TotalCount === 3 && top3DoneCount === 3 && (
              <div className="rounded-xl bg-[#3B7A57]/12 dark:bg-[#66B588]/15 border border-[#3B7A57]/25 px-4 py-2.5 text-xs font-medium text-[#3B7A57] dark:text-[#66B588]">
                All three done. That&apos;s the day won.
              </div>
            )}

            {remainingTop3Slots > 0 && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!top3Input.trim()) return;
                  await onAddTask({
                    title: top3Input,
                    priority: top3Priority,
                    estimatedMinutes: top3Duration,
                    dueDate: viewDateKey,
                    isTop3: true,
                  });
                  setTop3Input('');
                }}
                className="space-y-2 pt-1"
              >
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={top3Input}
                    onChange={(e) => setTop3Input(e.target.value)}
                    placeholder={`Add must-do (${remainingTop3Slots} open slot${remainingTop3Slots === 1 ? '' : 's'})`}
                    maxLength={240}
                    className={`flex-1 px-3 py-2 text-sm ${INPUT_CLASS}`}
                  />
                  <button
                    type="submit"
                    className={`px-4 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 ${PRIMARY_BTN_CLASS}`}
                  >
                    Add
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  {(['high', 'medium', 'low'] as PriorityLevel[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setTop3Priority(p)}
                      className={`px-2 py-0.5 rounded-md border capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A] ${
                        top3Priority === p
                          ? 'border-[#30465A] bg-[#30465A] dark:bg-[#496987] dark:border-[#496987] text-white font-medium'
                          : 'border-[#E1E4E7] bg-[#F7F6F2] dark:bg-[#15181C] dark:border-[#2D333C] text-[#5A626D] dark:text-[#A3ACB8] hover:border-[#30465A]'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                  <span className="text-[#E1E4E7] dark:text-[#2D333C]">|</span>
                  {[10, 25, 45, 60].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setTop3Duration(m)}
                      className={`px-2 py-0.5 rounded-md border tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A] ${
                        top3Duration === m
                          ? 'border-[#30465A] bg-[#30465A] dark:bg-[#496987] dark:border-[#496987] text-white font-medium'
                          : 'border-[#E1E4E7] bg-[#F7F6F2] dark:bg-[#15181C] dark:border-[#2D333C] text-[#5A626D] dark:text-[#A3ACB8] hover:border-[#30465A]'
                      }`}
                    >
                      {m === 60 ? '1h' : `${m}m`}
                    </button>
                  ))}
                </div>
              </form>
            )}
          </div>

          {/* TO-DO LIST */}
          <div className={`${CARD_CLASS} space-y-4 transition-opacity ${lowEnergyMode ? 'opacity-80' : ''}`}>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-[#23272D] dark:text-[#ECEFF2]">
                  To-do list
                </h2>
                <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                  Everything else for the day · unfinished tasks stay until completed or rescheduled
                </p>
              </div>
              <span className="text-xs text-[#5A626D] dark:text-[#A3ACB8] tabular-nums">
                {todoDoneCount} of {todoTotalCount} done
              </span>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!todoInput.trim()) return;
                await onAddTask({
                  title: todoInput,
                  priority: todoPriority,
                  estimatedMinutes: todoDuration,
                  dueDate: todoDueDate || viewDateKey,
                  recurrence: todoRecurrence,
                  customDays: todoRecurrence === 'custom' ? todoCustomDays : [],
                });
                setTodoInput('');
              }}
              className="space-y-2.5"
            >
              <div className="flex gap-2">
                <input
                  type="text"
                  value={todoInput}
                  onChange={(e) => setTodoInput(e.target.value)}
                  placeholder="Add a to-do"
                  maxLength={240}
                  className={`flex-1 px-3 py-2 text-sm ${INPUT_CLASS}`}
                />
                <button
                  type="submit"
                  className={`px-4 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 ${PRIMARY_BTN_CLASS}`}
                >
                  Add
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {(['high', 'medium', 'low', 'none'] as PriorityLevel[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setTodoPriority(p)}
                    className={`px-2 py-0.5 rounded-md border capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A] ${
                      todoPriority === p
                        ? 'border-[#30465A] bg-[#30465A] dark:bg-[#496987] dark:border-[#496987] text-white font-medium'
                        : 'border-[#E1E4E7] bg-[#F7F6F2] dark:bg-[#15181C] dark:border-[#2D333C] text-[#5A626D] dark:text-[#A3ACB8] hover:border-[#30465A]'
                    }`}
                  >
                    {p === 'none' ? 'No priority' : p}
                  </button>
                ))}
                <span className="text-[#E1E4E7] dark:text-[#2D333C]">|</span>
                {[10, 25, 45, 60].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setTodoDuration(m)}
                    className={`px-2 py-0.5 rounded-md border tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A] ${
                      todoDuration === m
                        ? 'border-[#30465A] bg-[#30465A] dark:bg-[#496987] dark:border-[#496987] text-white font-medium'
                        : 'border-[#E1E4E7] bg-[#F7F6F2] dark:bg-[#15181C] dark:border-[#2D333C] text-[#5A626D] dark:text-[#A3ACB8] hover:border-[#30465A]'
                    }`}
                  >
                    {m === 60 ? '1h' : `${m}m`}
                  </button>
                ))}
                <span className="text-[#E1E4E7] dark:text-[#2D333C]">|</span>
                {(['once', 'daily', 'weekdays', 'custom'] as RecurrenceType[]).map((rec) => (
                  <button
                    key={rec}
                    type="button"
                    onClick={() => setTodoRecurrence(rec)}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A] ${
                      todoRecurrence === rec
                        ? 'border-[#30465A] bg-[#30465A] dark:bg-[#496987] dark:border-[#496987] text-white font-medium'
                        : 'border-[#E1E4E7] bg-[#F7F6F2] dark:bg-[#15181C] dark:border-[#2D333C] text-[#5A626D] dark:text-[#A3ACB8] hover:border-[#30465A]'
                    }`}
                  >
                    {rec !== 'once' && <Repeat className="w-2.5 h-2.5" />}
                    <span>{rec}</span>
                  </button>
                ))}
                <input
                  type="date"
                  value={todoDueDate}
                  onChange={(e) => setTodoDueDate(e.target.value)}
                  className="rounded-md border border-[#D4D8DD] dark:border-[#373E49] bg-[#FFFFFF] dark:bg-[#15181C] text-[#23272D] dark:text-[#ECEFF2] px-2 py-0.5 text-[11px] focus:outline-none focus:border-[#30465A] focus:ring-2 focus:ring-[#30465A]/20"
                  aria-label="Due date"
                />
              </div>

              {todoRecurrence === 'custom' && (
                <div className="flex flex-wrap items-center gap-1 text-[11px]">
                  <span className="text-[#5A626D] dark:text-[#A3ACB8] mr-1">Repeat on:</span>
                  {DAY_LABELS.map((label, dow) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => toggleCustomDay(dow)}
                      className={`px-2 py-0.5 rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A] ${
                        todoCustomDays.includes(dow)
                          ? 'border-[#30465A] bg-[#30465A] dark:bg-[#496987] dark:border-[#496987] text-white font-medium'
                          : 'border-[#E1E4E7] bg-[#F7F6F2] dark:bg-[#15181C] dark:border-[#2D333C] text-[#5A626D] dark:text-[#A3ACB8] hover:border-[#30465A]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </form>

            {todoTotalCount === 0 ? (
              <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8] py-1">
                Nothing else here yet. Add anything, big or tiny.
              </p>
            ) : (
              <ul className="divide-y divide-[#E1E4E7] dark:divide-[#2D333C]">
                {todoProjectTasks.map((pt) => (
                  <li key={pt.id} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => onToggleProjectTask && void onToggleProjectTask(pt)}
                          aria-label={`Mark ${pt.title} as ${pt.completed ? 'incomplete' : 'complete'}`}
                          className={`mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A] ${
                            pt.completed
                              ? 'bg-[#30465A] border-[#30465A] dark:bg-[#496987] dark:border-[#496987] text-white'
                              : 'border-[#30465A]/50 bg-[#FFFFFF] dark:bg-[#1D2127] hover:border-[#30465A]'
                          }`}
                        >
                          {pt.completed && <Check className="w-3 h-3" />}
                        </button>
                        <div className="min-w-0">
                          <p
                            className={`text-sm leading-snug ${
                              pt.completed
                                ? 'line-through text-[#5A626D] dark:text-[#6E7785]'
                                : 'text-[#23272D] dark:text-[#ECEFF2]'
                            }`}
                          >
                            {pt.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#5A626D] dark:text-[#A3ACB8] flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenProject?.(pt.projectId)}
                              className="px-1.5 py-0.5 rounded bg-[#EEF2F5] dark:bg-[#252A32] text-[#23272D] dark:text-[#9DB6CE] font-medium hover:underline"
                            >
                              {pt.projectName}
                            </button>
                            {pt.priority !== 'none' && (
                              <span
                                className={`font-semibold capitalize ${
                                  pt.priority === 'high'
                                    ? 'text-[#B91C1C] dark:text-[#F87171]'
                                    : pt.priority === 'medium'
                                      ? 'text-[#30465A] dark:text-[#9DB6CE]'
                                      : ''
                                }`}
                              >
                                {pt.priority}
                              </span>
                            )}
                            {pt.estimatedMinutes > 0 && `· ${formatDurationBadge(pt.estimatedMinutes)}`}
                            {pt.dueDate && `· Due ${pt.dueDate}`}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {remainingTop3Slots > 0 && !pt.completed && onUpdateProjectTask && (
                          <button
                            type="button"
                            onClick={() =>
                              void onUpdateProjectTask(pt.id, {
                                isTop3: true,
                                top3Order: top3CombinedCount + 1,
                                top3Date: viewDateKey,
                              })
                            }
                            title="Make Top 3"
                            className="p-1.5 rounded-lg text-[#5A626D] hover:text-[#30465A] dark:hover:text-[#9DB6CE] hover:bg-[#EEF2F5] dark:hover:bg-[#252A32] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                          >
                            <Star className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {!pt.completed && onStartFocusProjectTask && (
                          <button
                            type="button"
                            onClick={() => onStartFocusProjectTask(pt)}
                            title="Focus on this task"
                            className="p-1.5 rounded-lg text-[#5A626D] hover:text-[#30465A] dark:hover:text-[#9DB6CE] hover:bg-[#EEF2F5] dark:hover:bg-[#252A32] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                          >
                            <Clock className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {onUpdateProjectTask && (
                          <button
                            type="button"
                            onClick={() =>
                              void onUpdateProjectTask(pt.id, { showInPlanner: false, isTop3: false })
                            }
                            title="Hide from daily planner (keeps task in workspace)"
                            className="px-1.5 py-1 rounded-lg text-[11px] font-medium text-[#5A626D] hover:text-[#23272D] dark:hover:text-[#ECEFF2] hover:bg-[#EEF2F5] dark:hover:bg-[#252A32] transition-colors"
                          >
                            Unpin
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
                {todoTasks.map((task) => {
                  const done = isTaskCompletedOnDate(task, dailyLog);
                  const isEditing = editingTaskId === task.id;
                  return (
                    <li key={task.id} className="py-2.5 first:pt-0 last:pb-0">
                      {isEditing ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className={`w-full px-2.5 py-1.5 text-sm ${INPUT_CLASS}`}
                          />
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <select
                              value={editPriority}
                              onChange={(e) => setEditPriority(e.target.value as PriorityLevel)}
                              className={`px-2 py-1 ${INPUT_CLASS}`}
                            >
                              <option value="high">High</option>
                              <option value="medium">Medium</option>
                              <option value="low">Low</option>
                              <option value="none">No priority</option>
                            </select>
                            <input
                              type="number"
                              min={0}
                              max={480}
                              value={editMinutes}
                              onChange={(e) => setEditMinutes(Number(e.target.value))}
                              className={`w-20 px-2 py-1 tabular-nums ${INPUT_CLASS}`}
                            />
                            <span className="text-[#5A626D] dark:text-[#A3ACB8]">min</span>
                            <input
                              type="date"
                              value={editDueDate}
                              onChange={(e) => setEditDueDate(e.target.value)}
                              className={`px-2 py-1 ${INPUT_CLASS}`}
                            />
                            <button
                              type="button"
                              onClick={() => void saveEditTask(task)}
                              className={`px-2.5 py-1 rounded-lg font-medium ${PRIMARY_BTN_CLASS}`}
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingTaskId(null)}
                              className="px-2 py-1 text-[#5A626D] hover:text-[#23272D] dark:hover:text-[#ECEFF2] rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => onRequestToggleTask(task)}
                              aria-label={`Mark ${task.title} as ${done ? 'incomplete' : 'complete'}`}
                              className={`mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A] ${
                                done
                                  ? 'bg-[#30465A] border-[#30465A] dark:bg-[#496987] dark:border-[#496987] text-white'
                                  : 'border-[#30465A]/50 bg-[#FFFFFF] dark:bg-[#1D2127] hover:border-[#30465A]'
                              }`}
                            >
                              {done && <Check className="w-3 h-3" />}
                            </button>
                            <div className="min-w-0">
                              <p
                                className={`text-sm leading-snug ${
                                  done
                                    ? 'line-through text-[#5A626D] dark:text-[#6E7785]'
                                    : 'text-[#23272D] dark:text-[#ECEFF2]'
                                }`}
                              >
                                {task.title}
                              </p>
                              <p className="mt-0.5 text-[11px] text-[#5A626D] dark:text-[#A3ACB8]">
                                {task.priority !== 'none' && (
                                  <span
                                    className={`font-semibold capitalize ${
                                      task.priority === 'high'
                                        ? 'text-[#B91C1C] dark:text-[#F87171]'
                                        : task.priority === 'medium'
                                          ? 'text-[#30465A] dark:text-[#9DB6CE]'
                                          : ''
                                    }`}
                                  >
                                    {task.priority}
                                  </span>
                                )}
                                {task.estimatedMinutes > 0 &&
                                  `${task.priority !== 'none' ? ' · ' : ''}${formatDurationBadge(task.estimatedMinutes)}`}
                                {task.recurrence !== 'once' && ` · ${task.recurrence}`}
                                {task.dueDate && task.dueDate < todayKey && !done && (
                                  <span className="text-[#B91C1C] dark:text-[#F87171]">
                                    {' '}
                                    · Due {task.dueDate}
                                  </span>
                                )}
                                {task.externalSource === 'google_tasks' && (
                                  <span>
                                    {' '}
                                    · {task.externalSynced ? 'Synced to Google Tasks' : 'Dashboard only'}
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {remainingTop3Slots > 0 && !done && (
                              <button
                                type="button"
                                onClick={() =>
                                  void onUpdateTask(task.id, {
                                    isTop3: true,
                                    top3Order: top3CombinedCount + 1,
                                    top3Date: viewDateKey,
                                  })
                                }
                                title="Make Top 3"
                                className="p-1.5 rounded-lg text-[#5A626D] hover:text-[#30465A] dark:hover:text-[#9DB6CE] hover:bg-[#EEF2F5] dark:hover:bg-[#252A32] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                              >
                                <Star className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {!done && (
                              <button
                                type="button"
                                onClick={() => onStartFocusTask(task)}
                                title="Focus on this task"
                                className="p-1.5 rounded-lg text-[#5A626D] hover:text-[#30465A] dark:hover:text-[#9DB6CE] hover:bg-[#EEF2F5] dark:hover:bg-[#252A32] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                              >
                                <Clock className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => startEditTask(task)}
                              title="Edit or reschedule"
                              className="p-1.5 rounded-lg text-[#5A626D] hover:text-[#23272D] dark:hover:text-[#ECEFF2] hover:bg-[#EEF2F5] dark:hover:bg-[#252A32] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDeleteTask(task.id)}
                              title="Delete task"
                              className="p-1.5 rounded-lg text-[#5A626D] hover:text-[#B91C1C] dark:hover:text-[#F87171] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* BRAIN DUMP (Optional) */}
          {!hidden.has('brainDump') && (
            <div className={`${CARD_CLASS} space-y-3 transition-opacity ${lowEnergyMode ? 'opacity-70' : ''}`}>
              <div>
                <div className="flex items-center gap-2">
                  <Feather className="w-4 h-4 text-[#30465A] dark:text-[#9DB6CE]" />
                  <h2 className="text-lg font-semibold tracking-tight text-[#23272D] dark:text-[#ECEFF2]">
                    Brain dump
                  </h2>
                </div>
                <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                  Get it out of your head. Sort it later, or turn a note into a task.
                </p>
              </div>

              <div className="flex gap-2 items-start">
                <textarea
                  rows={2}
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      if (noteInput.trim()) {
                        void onAddNote(noteInput);
                        setNoteInput('');
                      }
                    }
                  }}
                  placeholder="Anything on your mind. Enter saves, Shift+Enter for a new line."
                  maxLength={2000}
                  className={`flex-1 px-3 py-2 text-sm resize-none ${INPUT_CLASS}`}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!noteInput.trim()) return;
                    void onAddNote(noteInput);
                    setNoteInput('');
                  }}
                  className={`px-4 py-2 rounded-xl text-xs font-medium shrink-0 ${PRIMARY_BTN_CLASS}`}
                >
                  Save
                </button>
              </div>

              {notes.length > 0 && (
                <ul className="divide-y divide-[#E1E4E7] dark:divide-[#2D333C]">
                  {notes.map((n) => (
                    <li key={n.id} className="py-2.5 first:pt-0 last:pb-0">
                      {editingNoteId === n.id ? (
                        <div className="space-y-2">
                          <textarea
                            rows={2}
                            value={editingNoteText}
                            onChange={(e) => setEditingNoteText(e.target.value)}
                            className={`w-full px-2.5 py-1.5 text-sm ${INPUT_CLASS}`}
                          />
                          <div className="flex gap-2 text-xs">
                            <button
                              type="button"
                              onClick={async () => {
                                await onUpdateNote(n.id, editingNoteText);
                                setEditingNoteId(null);
                              }}
                              className={`px-2.5 py-1 rounded-lg font-medium ${PRIMARY_BTN_CLASS}`}
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingNoteId(null)}
                              className="px-2 py-1 text-[#5A626D] hover:text-[#23272D] dark:hover:text-[#ECEFF2] rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-sm text-[#23272D] dark:text-[#ECEFF2] whitespace-pre-wrap">
                            {n.content}
                          </p>
                          <div className="flex items-center gap-1.5 shrink-0 text-xs">
                            {!n.convertedTaskId ? (
                              <button
                                type="button"
                                onClick={() => void onConvertNoteToTask(n)}
                                className="inline-flex items-center gap-0.5 px-2.5 py-1 rounded-lg bg-[#EEF2F5] dark:bg-[#252A32] border border-[#E1E4E7] dark:border-[#2D333C] text-[#23272D] dark:text-[#ECEFF2] hover:border-[#30465A] whitespace-nowrap font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                              >
                                <span>Do today</span>
                                <ArrowUpRight className="w-3 h-3" />
                              </button>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-[#3B7A57]/15 text-[#3B7A57] dark:bg-[#66B588]/20 dark:text-[#66B588] text-[11px] font-medium">
                                Added to tasks
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNoteId(n.id);
                                setEditingNoteText(n.content);
                              }}
                              title="Edit note"
                              className="p-1 text-[#5A626D] hover:text-[#23272D] dark:hover:text-[#ECEFF2] rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDeleteNote(n.id)}
                              title="Delete note"
                              className="p-1 text-[#5A626D] hover:text-[#B91C1C] dark:hover:text-[#F87171] rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
