import React from 'react';
import { Check, Sprout } from 'lucide-react';
import {
  computeGardenLevel,
  GARDEN_CATALOG,
  GARDEN_LEVEL_MILESTONES,
} from '../constants/garden';
import { GardenState, RewardHistoryEntry, UserProfile } from '../types';

interface GardenViewProps {
  profile: UserProfile;
  garden: GardenState | null;
  history: RewardHistoryEntry[];
  onUnlock: (itemId: string, name: string, cost: number) => Promise<void>;
  onToggleActive: (itemId: string) => Promise<void>;
  onToggleBackdrop: () => Promise<void>;
  onBack: () => void;
}

export const GardenView: React.FC<GardenViewProps> = ({
  profile,
  garden,
  history,
  onUnlock,
  onToggleActive,
  onToggleBackdrop,
  onBack,
}) => {
  const xp = garden?.xp ?? 0;
  const blossoms = garden?.blossoms ?? 0;
  const unlocked = garden?.unlockedDecorations ?? [];
  const active = garden?.activeDecorations ?? [];
  const levelInfo = computeGardenLevel(xp);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#23272D] dark:text-[#ECEFF2]">
            Garden
          </h2>
          <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8]">
            Optional rewards earned steadily as you finish tasks and daily routines.
          </p>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2 rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] text-sm font-medium text-[#23272D] dark:text-[#ECEFF2] hover:border-[#30465A] hover:bg-[#F7F6F2] dark:hover:bg-[#252A32] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
        >
          Back to planner
        </button>
      </div>

      {/* Level & Blossoms Summary */}
      <div className="rounded-2xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] p-6 space-y-5 shadow-[0_1px_3px_rgba(35,39,45,0.04)] dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#F7F6F2] dark:bg-[#252A32] border border-[#E1E4E7] dark:border-[#2D333C] flex items-center justify-center text-2xl">
              {levelInfo.emoji}
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-[#30465A] dark:text-[#9DB6CE] font-semibold">
                {levelInfo.title} · Level {levelInfo.level}
              </p>
              <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8] tabular-nums">
                {levelInfo.currentLevelXp} / {levelInfo.nextLevelXp} XP to Level {levelInfo.level + 1}{' '}
                · {xp} XP total
              </p>
            </div>
          </div>

          <div className="text-right">
            <p className="text-2xl font-semibold tracking-tight text-[#23272D] dark:text-[#ECEFF2] tabular-nums">
              ✿ {blossoms}{' '}
              <span className="text-sm font-normal text-[#5A626D] dark:text-[#A3ACB8]">
                blossoms
              </span>
            </p>
            <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
              Spending blossoms never lowers your XP
            </p>
          </div>
        </div>

        <div className="h-2.5 w-full rounded-full bg-[#EEF2F5] dark:bg-[#252A32] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#30465A] dark:bg-[#496987] transition-[width] duration-300"
            style={{ width: `${levelInfo.progressPercent}%` }}
          />
        </div>

        {/* Milestones Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 pt-1">
          {GARDEN_LEVEL_MILESTONES.map((m) => {
            const reached = levelInfo.level >= m.level;
            return (
              <div
                key={m.title}
                className={`rounded-xl p-2.5 text-center border text-xs ${
                  reached
                    ? 'border-[#30465A]/30 bg-[#EEF2F5] dark:border-[#496987]/40 dark:bg-[#252A32] text-[#23272D] dark:text-[#ECEFF2]'
                    : 'border-[#E1E4E7] dark:border-[#2D333C] text-[#5A626D] dark:text-[#6E7785] opacity-70'
                }`}
              >
                <div className="text-base">{m.emoji}</div>
                <div className="font-medium truncate mt-0.5">{m.title}</div>
                <div className="text-[11px] tabular-nums">Lv {m.level}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Your Garden Display */}
      <div className="rounded-2xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] p-6 space-y-4 shadow-[0_1px_3px_rgba(35,39,45,0.04)] dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold tracking-tight flex items-center gap-2 text-[#23272D] dark:text-[#ECEFF2]">
              <Sprout className="w-4 h-4 text-[#3B7A57] dark:text-[#66B588]" />
              <span>Your garden bed</span>
            </h3>
            <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
              Each task awards {profile.xpPerTask} XP &amp; {profile.blossomsPerTask} blossoms; each
              routine item awards {profile.xpPerRoutine} XP &amp; {profile.blossomsPerRoutine}{' '}
              blossoms once per day.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-[#5A626D] dark:text-[#A3ACB8] cursor-pointer">
            <input
              type="checkbox"
              checked={profile.showGardenBackdrop}
              onChange={() => void onToggleBackdrop()}
              className="accent-[#30465A] w-4 h-4"
            />
            <span>Show along bottom of planner</span>
          </label>
        </div>

        {unlocked.length === 0 ? (
          <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8]">
            Complete tasks or routines to earn blossoms, then unlock flowers and companions below.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {GARDEN_CATALOG.filter((item) => unlocked.includes(item.id)).map((item) => {
              const isActive = active.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void onToggleActive(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A] ${
                    isActive
                      ? 'bg-[#F7F6F2] dark:bg-[#252A32] border-[#30465A] dark:border-[#496987] text-[#23272D] dark:text-[#ECEFF2]'
                      : 'border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] text-[#5A626D] dark:text-[#A3ACB8] opacity-70'
                  }`}
                >
                  <span>{item.emoji}</span>
                  <span>{item.name}</span>
                  {isActive && <Check className="w-3 h-3 text-[#3B7A57] dark:text-[#66B588]" />}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Unlockable Catalog */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {GARDEN_CATALOG.map((item) => {
          const isUnlocked = unlocked.includes(item.id);
          const canAfford = blossoms >= item.cost;
          return (
            <div
              key={item.id}
              className="rounded-2xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] p-4 flex flex-col justify-between gap-3 shadow-[0_1px_3px_rgba(35,39,45,0.04)] dark:shadow-none"
            >
              <div>
                <div className="text-2xl mb-1">{item.emoji}</div>
                <p className="text-sm font-semibold text-[#23272D] dark:text-[#ECEFF2]">
                  {item.name}
                </p>
                <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8] mt-0.5">
                  {item.description}
                </p>
              </div>
              {isUnlocked ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#3B7A57] dark:text-[#66B588]">
                  <Check className="w-3.5 h-3.5 text-[#3B7A57] dark:text-[#66B588]" />
                  Unlocked
                </span>
              ) : (
                <button
                  type="button"
                  disabled={!canAfford}
                  onClick={() => void onUnlock(item.id, item.name, item.cost)}
                  className={`w-full py-1.5 rounded-xl text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A] ${
                    canAfford
                      ? 'bg-[#30465A] text-white border border-[#30465A] hover:bg-[#253747] dark:bg-[#496987] dark:border-[#496987]'
                      : 'bg-[#F7F6F2] dark:bg-[#15181C] text-[#5A626D] border border-[#E1E4E7] dark:border-[#2D333C] opacity-60 cursor-not-allowed'
                  }`}
                >
                  Unlock for {item.cost} ✿
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Reward History */}
      <div className="rounded-2xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] p-5 space-y-3 shadow-[0_1px_3px_rgba(35,39,45,0.04)] dark:shadow-none">
        <h3 className="text-lg font-semibold tracking-tight text-[#23272D] dark:text-[#ECEFF2]">
          Recent reward history
        </h3>
        {history.length === 0 ? (
          <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8]">
            Your earned XP and blossom log will appear here.
          </p>
        ) : (
          <ul className="divide-y divide-[#E1E4E7] dark:divide-[#2D333C]">
            {history.map((entry) => (
              <li
                key={entry.id}
                className="py-2 flex items-center justify-between gap-3 text-xs"
              >
                <span className="text-[#23272D] dark:text-[#ECEFF2] truncate">
                  {entry.label}
                </span>
                <span className="font-mono-tabular text-[#5A626D] dark:text-[#A3ACB8] whitespace-nowrap shrink-0">
                  {entry.xpDelta > 0 ? `+${entry.xpDelta} XP ` : ''}
                  {entry.blossomsDelta > 0
                    ? `+${entry.blossomsDelta} ✿`
                    : `${entry.blossomsDelta} ✿`}{' '}
                  · {entry.dateKey}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
