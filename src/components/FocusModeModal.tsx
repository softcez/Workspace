import React, { useEffect, useState } from 'react';
import { Coffee, Pause, Play, RotateCcw, Sparkles, X } from 'lucide-react';
import { FocusTimerState, PlannerTask, UserProfile } from '../types';

interface FocusModeModalProps {
  open: boolean;
  timer: FocusTimerState | null;
  profile: UserProfile;
  tasks: PlannerTask[];
  projectTasks?: Array<{
    id: string;
    title: string;
    projectName?: string;
    isTop3?: boolean;
    showInPlanner?: boolean;
    completed?: boolean;
  }>;
  onClose: () => void;
  onUpdateTimer: (next: Partial<FocusTimerState>) => Promise<void>;
}

export const FocusModeModal: React.FC<FocusModeModalProps> = ({
  open,
  timer,
  profile,
  tasks,
  projectTasks = [],
  onClose,
  onUpdateTimer,
}) => {
  const [tickNow, setTickNow] = useState(() => Date.now());
  const [customFocusMin, setCustomFocusMin] = useState(profile.focusMinutes || 25);
  const [customBreakMin, setCustomBreakMin] = useState(profile.breakMinutes || 5);

  useEffect(() => {
    setCustomFocusMin(profile.focusMinutes || 25);
    setCustomBreakMin(profile.breakMinutes || 5);
  }, [profile.focusMinutes, profile.breakMinutes]);

  useEffect(() => {
    if (!open && timer?.status !== 'running') return;
    const id = setInterval(() => {
      setTickNow(Date.now());
    }, 500);
    return () => clearInterval(id);
  }, [open, timer?.status]);

  if (!open) return null;

  const mode = timer?.mode ?? 'focus';
  const status = timer?.status ?? 'idle';
  const defaultSec = (mode === 'focus' ? customFocusMin : customBreakMin) * 60;

  let remainingSeconds = timer?.pausedRemainingSeconds ?? defaultSec;
  if (status === 'running' && timer?.targetEndAtMs) {
    remainingSeconds = Math.max(0, Math.ceil((timer.targetEndAtMs - tickNow) / 1000));
  }

  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const totalSec = timer?.durationSeconds || defaultSec;
  const pct = totalSec > 0 ? Math.min(100, Math.max(0, ((totalSec - remainingSeconds) / totalSec) * 100)) : 0;

  const activeTasks = tasks.filter((t) => !t.completed);
  const activeProjectTasks = projectTasks.filter(
    (pt) => !pt.completed && (pt.showInPlanner || pt.isTop3)
  );

  const handleStart = async () => {
    const rem = remainingSeconds > 0 ? remainingSeconds : defaultSec;
    await onUpdateTimer({
      status: 'running',
      durationSeconds: timer?.durationSeconds || defaultSec,
      targetEndAtMs: Date.now() + rem * 1000,
      pausedRemainingSeconds: rem,
    });
  };

  const handlePause = async () => {
    const rem =
      status === 'running' && timer?.targetEndAtMs
        ? Math.max(0, Math.ceil((timer.targetEndAtMs - Date.now()) / 1000))
        : remainingSeconds;
    await onUpdateTimer({
      status: 'paused',
      targetEndAtMs: 0,
      pausedRemainingSeconds: rem,
    });
  };

  const handleReset = async (nextMode: 'focus' | 'break' = mode) => {
    const dur = (nextMode === 'focus' ? customFocusMin : customBreakMin) * 60;
    await onUpdateTimer({
      mode: nextMode,
      status: 'idle',
      durationSeconds: dur,
      targetEndAtMs: 0,
      pausedRemainingSeconds: dur,
    });
  };

  const handleSelectTask = async (taskId: string) => {
    const foundPersonal = tasks.find((t) => t.id === taskId);
    const foundProject = projectTasks.find((t) => t.id === taskId);
    const found = foundPersonal || foundProject;
    await onUpdateTimer({
      taskId: found ? found.id : '',
      taskTitle: found ? found.title : '',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Focus Mode timer"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#15181C] p-6 sm:p-7 shadow-[0_12px_36px_rgba(35,39,45,0.16)] space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#30465A] dark:text-[#9DB6CE]" />
            <h2 className="text-xl font-semibold tracking-tight text-[#23272D] dark:text-[#ECEFF2]">
              Focus Mode
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Focus Mode"
            className="p-1.5 rounded-xl text-[#5A626D] dark:text-[#A3ACB8] hover:text-[#23272D] dark:hover:text-[#ECEFF2] hover:bg-[#EEF2F5] dark:hover:bg-[#252A32] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#FFFFFF] dark:bg-[#1D2127] border border-[#E1E4E7] dark:border-[#2D333C]">
          <button
            type="button"
            onClick={() => void handleReset('focus')}
            className={`flex-1 py-2 rounded-lg text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A] ${
              mode === 'focus'
                ? 'bg-[#30465A] dark:bg-[#496987] text-white'
                : 'text-[#5A626D] dark:text-[#A3ACB8] hover:text-[#23272D] dark:hover:text-[#ECEFF2]'
            }`}
          >
            Focus ({customFocusMin}m)
          </button>
          <button
            type="button"
            onClick={() => void handleReset('break')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A] ${
              mode === 'break'
                ? 'bg-[#30465A] dark:bg-[#496987] text-white'
                : 'text-[#5A626D] dark:text-[#A3ACB8] hover:text-[#23272D] dark:hover:text-[#ECEFF2]'
            }`}
          >
            <Coffee className="w-3.5 h-3.5" />
            <span>Break ({customBreakMin}m)</span>
          </button>
        </div>

        {/* Selected Task */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
            Working on
          </label>
          <select
            value={timer?.taskId || ''}
            onChange={(e) => void handleSelectTask(e.target.value)}
            className="w-full rounded-xl border border-[#D4D8DD] dark:border-[#373E49] bg-[#FFFFFF] dark:bg-[#1D2127] px-3 py-2 text-sm text-[#23272D] dark:text-[#ECEFF2] focus:outline-none focus:border-[#30465A] focus:ring-2 focus:ring-[#30465A]/20"
          >
            <option value="">Open focus session</option>
            {activeTasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.isTop3 ? '★ ' : ''}
                {t.title}
              </option>
            ))}
            {activeProjectTasks.map((pt) => (
              <option key={pt.id} value={pt.id}>
                {pt.isTop3 ? '★ ' : ''}
                {pt.title}
                {pt.projectName ? ` · ${pt.projectName}` : ''}
              </option>
            ))}
          </select>
          {timer?.taskTitle && (
            <p className="text-xs text-[#30465A] dark:text-[#9DB6CE]">
              Focused on: {timer.taskTitle}
            </p>
          )}
        </div>

        {/* Timer Readout */}
        <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#1D2127] border border-[#E1E4E7] dark:border-[#2D333C] p-6 text-center space-y-4 shadow-[0_1px_3px_rgba(35,39,45,0.04)] dark:shadow-none">
          <div className="font-mono-tabular text-5xl sm:text-6xl font-semibold tracking-tight text-[#23272D] dark:text-[#ECEFF2]">
            {formatted}
          </div>

          <div className="h-1.5 w-full rounded-full bg-[#EEF2F5] dark:bg-[#252A32] overflow-hidden">
            <div
              className="h-full bg-[#30465A] dark:bg-[#496987] transition-[width] duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>

          <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
            {remainingSeconds === 0
              ? 'Session complete. Take a breath.'
              : status === 'running'
                ? 'Synced across sessions via timestamp — safe to switch tabs.'
                : status === 'paused'
                  ? 'Paused'
                  : 'Ready when you are'}
          </p>

          <div className="flex items-center justify-center gap-3 pt-1">
            {status === 'running' && remainingSeconds > 0 ? (
              <button
                type="button"
                onClick={() => void handlePause()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#30465A] text-white border border-[#30465A] hover:bg-[#253747] dark:bg-[#496987] dark:border-[#496987] text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
              >
                <Pause className="w-4 h-4" />
                <span>Pause</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleStart()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#30465A] text-white border border-[#30465A] hover:bg-[#253747] dark:bg-[#496987] dark:border-[#496987] text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
              >
                <Play className="w-4 h-4" />
                <span>{status === 'paused' && remainingSeconds > 0 ? 'Resume' : 'Start'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleReset(mode)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] text-sm font-medium text-[#5A626D] dark:text-[#A3ACB8] hover:text-[#23272D] dark:hover:text-[#ECEFF2] hover:border-[#30465A] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Quick duration presets */}
        <div className="flex items-center justify-between gap-2 text-xs text-[#5A626D] dark:text-[#A3ACB8]">
          <span>Presets:</span>
          <div className="flex items-center gap-1.5">
            {[15, 25, 45, 60].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setCustomFocusMin(m);
                  if (status === 'idle') {
                    void onUpdateTimer({
                      mode: 'focus',
                      durationSeconds: m * 60,
                      pausedRemainingSeconds: m * 60,
                      targetEndAtMs: 0,
                    });
                  }
                }}
                className={`px-2.5 py-1 rounded-lg border text-xs tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A] ${
                  customFocusMin === m
                    ? 'border-[#30465A] text-white bg-[#30465A] dark:bg-[#496987] dark:border-[#496987] font-medium'
                    : 'border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] hover:border-[#30465A]'
                }`}
              >
                {m}m
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
