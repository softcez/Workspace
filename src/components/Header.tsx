import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudOff,
  CreditCard,
  Eye,
  FileText,
  LayoutDashboard,
  Loader2,
  Moon,
  Settings,
  Sprout,
  Sun,
  Users,
} from 'lucide-react';
import {
  AppNavTab,
  ClientWorkspace,
  GardenState,
  SyncStatus,
  ThemeMode,
  UserProfile,
} from '../types';
import { computeGardenLevel } from '../constants/garden';
import { formatDisplayDate, getLocalClockParts, shiftDateKey } from '../utils/time';
import { Wordmark } from './Wordmark';

interface HeaderProps {
  profile: UserProfile;
  viewDateKey: string;
  todayKey: string;
  dailyNote?: string;
  syncStatus: SyncStatus;
  garden: GardenState | null;
  activeTab: AppNavTab;
  isManager: boolean;
  previewAsClient: boolean;
  workspaces: ClientWorkspace[];
  selectedClientId: string | null;
  onSelectClientId: (clientId: string) => void;
  onTogglePreviewAsClient: () => void;
  onChangeTab: (tab: AppNavTab) => void;
  onChangeDate: (dateKey: string) => void;
  onToggleTheme: (nextTheme: ThemeMode) => void;
  onOpenFocusMode: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  profile,
  viewDateKey,
  todayKey,
  dailyNote,
  syncStatus,
  garden,
  activeTab,
  isManager,
  previewAsClient,
  workspaces,
  selectedClientId,
  onSelectClientId,
  onTogglePreviewAsClient,
  onChangeTab,
  onChangeDate,
  onToggleTheme,
  onOpenFocusMode,
}) => {
  const [now, setNow] = useState(() => new Date());
  const [systemPrefersDark, setSystemPrefersDark] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)').matches : false
  );

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setSystemPrefersDark(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const clock = getLocalClockParts(profile.timezone || 'Asia/Jakarta', now);
  const isToday = viewDateKey === todayKey;
  const gardenHidden = profile.hiddenSections?.includes('garden');
  const levelInfo = computeGardenLevel(garden?.xp ?? 0);

  const activeWorkspace =
    workspaces.find((w) => w.clientId === selectedClientId) ?? workspaces[0] ?? null;

  const isDarkActive =
    profile.theme === 'dark' || (profile.theme === 'system' && systemPrefersDark);

  const navBtnClass = (isActive: boolean) =>
    `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A] dark:focus-visible:ring-[#496987] ${
      isActive
        ? 'bg-[#30465A] text-white dark:bg-[#496987] dark:text-[#ECEFF2]'
        : 'text-[#5A626D] dark:text-[#A3ACB8] hover:text-[#23272D] dark:hover:text-[#ECEFF2] hover:bg-[#EFECE6] dark:hover:bg-[#252A32]'
    }`;

  return (
    <header className="no-print bg-[#FFFFFF] dark:bg-[#1D2127] border-b border-[#E1E4E7] dark:border-[#2D333C]">
      {/* Clean Header Top Band */}
      <div className="border-b border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2]/75 dark:bg-[#15181C]/60">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <Wordmark compact />
                {activeWorkspace?.name && (
                  <>
                    <span className="text-[#D4D8DD] dark:text-[#2D333C]" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-sm font-medium text-[#30465A] dark:text-[#9DB6CE]">
                      {activeWorkspace.name}
                    </span>
                  </>
                )}
                <span className="text-[#D4D8DD] dark:text-[#2D333C]" aria-hidden="true">
                  /
                </span>
                <span className="text-xs text-[#5A626D] dark:text-[#A3ACB8] whitespace-nowrap">
                  {profile.city ? `${profile.city} · ` : ''}
                  {profile.timezone}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#23272D] dark:text-[#ECEFF2]">
                {clock.greeting},{' '}
                <span className="text-[#30465A] dark:text-[#9DB6CE]">{profile.name}.</span>
              </h1>

              {dailyNote && (
                <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8] max-w-2xl leading-relaxed">
                  {dailyNote}
                </p>
              )}
            </div>

            <div className="flex flex-col sm:flex-row lg:flex-col sm:items-center lg:items-end gap-2.5 shrink-0">
              {/* Live Clock */}
              <div className="flex items-center gap-1.5 font-mono-tabular text-xl sm:text-2xl font-semibold text-[#23272D] dark:text-[#ECEFF2] tracking-tight">
                <span className="px-2.5 py-0.5 rounded-lg bg-[#FFFFFF] dark:bg-[#1D2127] border border-[#E1E4E7] dark:border-[#2D333C]">
                  {clock.hour12Str}
                </span>
                <span className="text-[#30465A] dark:text-[#9DB6CE]">:</span>
                <span className="px-2.5 py-0.5 rounded-lg bg-[#FFFFFF] dark:bg-[#1D2127] border border-[#E1E4E7] dark:border-[#2D333C]">
                  {clock.minuteStr}
                </span>
                <span className="text-xs font-sans font-medium text-[#5A626D] dark:text-[#A3ACB8] ml-0.5">
                  {clock.ampm}
                </span>
              </div>

              {/* Date Navigation */}
              <div className="flex items-center gap-1 bg-[#FFFFFF] dark:bg-[#1D2127] border border-[#E1E4E7] dark:border-[#2D333C] rounded-xl px-1.5 py-1">
                <button
                  type="button"
                  onClick={() => onChangeDate(shiftDateKey(viewDateKey, -1))}
                  aria-label="Previous day"
                  className="p-1.5 rounded-lg text-[#5A626D] dark:text-[#A3ACB8] hover:text-[#23272D] dark:hover:text-[#ECEFF2] hover:bg-[#EFECE6] dark:hover:bg-[#252A32] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onChangeDate(todayKey)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A] ${
                    isToday
                      ? 'bg-[#EFECE6] text-[#23272D] dark:bg-[#252A32] dark:text-[#ECEFF2]'
                      : 'text-[#23272D] dark:text-[#ECEFF2] hover:bg-[#EFECE6] dark:hover:bg-[#252A32]'
                  }`}
                  title="Jump to Today"
                >
                  {isToday ? `Today · ${formatDisplayDate(viewDateKey)}` : formatDisplayDate(viewDateKey)}
                </button>
                <button
                  type="button"
                  onClick={() => onChangeDate(shiftDateKey(viewDateKey, 1))}
                  aria-label="Next day"
                  className="p-1.5 rounded-lg text-[#5A626D] dark:text-[#A3ACB8] hover:text-[#23272D] dark:hover:text-[#ECEFF2] hover:bg-[#EFECE6] dark:hover:bg-[#252A32] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Unified Navigation Bar: Dashboard → Onboarding → Meetings → Reports → Billing → Garden */}
      <div className="bg-[#FFFFFF] dark:bg-[#1D2127]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <nav className="flex flex-wrap items-center gap-1 sm:gap-1.5" aria-label="Primary views">
            <button
              type="button"
              onClick={() => onChangeTab('dashboard')}
              className={navBtnClass(activeTab === 'dashboard')}
            >
              <LayoutDashboard className="w-4 h-4" />
              <span>Dashboard</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeTab('onboarding')}
              className={navBtnClass(activeTab === 'onboarding')}
            >
              <BookOpen className="w-4 h-4" />
              <span>Onboarding</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeTab('meetings')}
              className={navBtnClass(activeTab === 'meetings')}
            >
              <CalendarDays className="w-4 h-4" />
              <span>Meetings</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeTab('reports')}
              className={navBtnClass(activeTab === 'reports')}
            >
              <FileText className="w-4 h-4" />
              <span>Reports</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeTab('billing')}
              className={navBtnClass(activeTab === 'billing')}
            >
              <CreditCard className="w-4 h-4" />
              <span>Billing</span>
            </button>

            {!gardenHidden && (
              <button
                type="button"
                onClick={() => onChangeTab('garden')}
                className={navBtnClass(activeTab === 'garden')}
              >
                <Sprout className="w-4 h-4" />
                <span>Garden</span>
                <span className="text-xs opacity-85 tabular-nums">
                  Lv {levelInfo.level} · {garden?.blossoms ?? 0}✿
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onChangeTab('settings')}
              className={navBtnClass(activeTab === 'settings')}
              aria-label="Settings"
            >
              <Settings className="w-4 h-4" />
              <span>Settings</span>
            </button>
          </nav>

          <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
            {/* Accurate Save / Sync Status */}
            <div
              className="flex items-center gap-1.5 text-xs text-[#5A626D] dark:text-[#A3ACB8] whitespace-nowrap mr-1"
              role="status"
              aria-live="polite"
            >
              {syncStatus === 'saving' && (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#30465A] dark:text-[#9DB6CE]" />
                  <span>Saving</span>
                </>
              )}
              {syncStatus === 'synced' && (
                <>
                  <Check className="w-3.5 h-3.5 text-[#3B7A57] dark:text-[#66B588]" />
                  <span className="text-[#3B7A57] dark:text-[#66B588]">All saved</span>
                </>
              )}
              {syncStatus === 'offline' && (
                <>
                  <CloudOff className="w-3.5 h-3.5 text-[#B45309] dark:text-[#FBBF24]" />
                  <span className="text-[#B45309] dark:text-[#FBBF24] font-medium">Offline</span>
                </>
              )}
              {syncStatus === 'error' && (
                <>
                  <AlertCircle className="w-3.5 h-3.5 text-[#B91C1C] dark:text-[#F87171]" />
                  <span className="text-[#B91C1C] dark:text-[#F87171] font-medium">Sync error</span>
                </>
              )}
            </div>

            {!isToday && activeTab === 'dashboard' && (
              <button
                type="button"
                onClick={() => onChangeDate(todayKey)}
                className="px-2.5 py-1.5 rounded-lg border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] text-xs font-medium text-[#23272D] dark:text-[#ECEFF2] hover:border-[#30465A] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
              >
                Today
              </button>
            )}

            {/* Active client workspace switcher */}
            {workspaces.length > 1 && (
              <select
                aria-label="Active client workspace"
                value={selectedClientId || workspaces[0]?.clientId || ''}
                onChange={(e) => onSelectClientId(e.target.value)}
                className="max-w-[170px] rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] px-2.5 py-1.5 text-xs font-medium text-[#23272D] dark:text-[#ECEFF2] focus:outline-none focus:border-[#30465A]"
              >
                {workspaces.map((ws) => (
                  <option key={ws.clientId} value={ws.clientId}>
                    {ws.name}
                  </option>
                ))}
              </select>
            )}

            {/* Owner-only Client Administration & Preview as Client */}
            {isManager && !previewAsClient && (
              <button
                type="button"
                onClick={() => onChangeTab('clients')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A] ${
                  activeTab === 'clients'
                    ? 'bg-[#30465A] text-white border-[#30465A] dark:bg-[#496987] dark:border-[#496987]'
                    : 'bg-[#F7F6F2] text-[#23272D] border-[#E1E4E7] hover:border-[#30465A] dark:bg-[#252A32] dark:text-[#ECEFF2] dark:border-[#2D333C]'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Manage clients</span>
              </button>
            )}

            {isManager && (
              <button
                type="button"
                onClick={onTogglePreviewAsClient}
                aria-pressed={previewAsClient}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A] ${
                  previewAsClient
                    ? 'bg-[#30465A] text-white border-[#30465A] dark:bg-[#496987] dark:border-[#496987]'
                    : 'bg-[#F7F6F2] text-[#23272D] border-[#E1E4E7] hover:border-[#30465A] dark:bg-[#252A32] dark:text-[#ECEFF2] dark:border-[#2D333C]'
                }`}
                title="Preview workspace as client"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{previewAsClient ? 'Exit client preview' : 'Preview as client'}</span>
              </button>
            )}

            {/* Compact Light / Dark Toggle right next to Focus Mode */}
            <button
              type="button"
              onClick={() => onToggleTheme(isDarkActive ? 'light' : 'dark')}
              aria-label={isDarkActive ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDarkActive ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] text-[#23272D] dark:text-[#ECEFF2] hover:border-[#30465A] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
            >
              {isDarkActive ? (
                <Sun className="w-4 h-4 text-[#FBBF24]" />
              ) : (
                <Moon className="w-4 h-4 text-[#5A626D]" />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenFocusMode}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#30465A] text-white border border-[#30465A] hover:bg-[#253747] dark:bg-[#496987] dark:border-[#496987] dark:hover:bg-[#3B5771] text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
            >
              <Clock className="w-4 h-4" />
              <span>Focus Mode</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
