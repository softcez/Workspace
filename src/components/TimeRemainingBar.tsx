import React, { useEffect, useState } from 'react';
import { UserProfile } from '../types';
import { computeTimeRemaining } from '../utils/time';

interface TimeRemainingBarProps {
  profile: UserProfile;
  doneTodayCount: number;
  totalTodayCount: number;
  onChangeHours: () => void;
}

export const TimeRemainingBar: React.FC<TimeRemainingBarProps> = ({
  profile,
  doneTodayCount,
  totalTodayCount,
  onChangeHours,
}) => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  const info = computeTimeRemaining(
    profile.wakeTime || '07:00',
    profile.bedTime || '23:30',
    profile.timezone || 'Asia/Jakarta',
    now
  );

  return (
    <div className="rounded-2xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] px-5 py-3.5 shadow-[0_1px_3px_rgba(35,39,45,0.04)] dark:shadow-none">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2">
        <span className="font-medium text-[#23272D] dark:text-[#ECEFF2] tabular-nums">
          {info.remainingLabel}
        </span>
        <span className="text-[#5A626D] dark:text-[#A3ACB8] tabular-nums">
          {doneTodayCount} of {totalTodayCount} done today
        </span>
      </div>

      <div className="h-2 w-full rounded-full bg-[#EEF2F5] dark:bg-[#252A32] overflow-hidden">
        <div
          className="h-full rounded-full bg-[#30465A] dark:bg-[#496987] transition-[width] duration-300"
          style={{ width: `${info.progressPercent}%` }}
        />
      </div>

      <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#5A626D] dark:text-[#A3ACB8] tabular-nums">
        <span>{profile.wakeTime || '07:00'}</span>
        <button
          type="button"
          onClick={onChangeHours}
          className="text-[#30465A] dark:text-[#9DB6CE] hover:text-[#253747] dark:hover:text-[#ECEFF2] underline-offset-2 hover:underline transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A] rounded px-1"
        >
          Change hours
        </button>
        <span>{profile.bedTime || '23:30'}</span>
      </div>
    </div>
  );
};
