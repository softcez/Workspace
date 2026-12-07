import React from 'react';
import {
  Briefcase,
  Calendar,
  ExternalLink,
  Mail,
  RefreshCw,
  Sparkles,
  Plus,
  Check,
  Target,
  FileSpreadsheet,
  ArrowUpRight,
  Unplug,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import {
  ClientProject,
  MorningBrief,
  PlannerTask,
  ProjectDeliverable,
  ProjectMeeting,
  ProjectTask,
  SuggestedPriorityItem,
  UserProfile,
} from '../types';
import { formatRelativeTimestamp, formatShortBadgeDate } from '../utils/time';
import { sanitizeExternalUrl } from '../utils/url';

export interface ClientBriefSummary {
  upcomingProjects: ClientProject[];
  overdueProjectTasks: ProjectTask[];
  upcomingProjectTasks: ProjectTask[];
  pendingDeliverables: ProjectDeliverable[];
  upcomingMeetings: ProjectMeeting[];
}

interface MorningBriefSectionProps {
  profile: UserProfile;
  brief: MorningBrief | null;
  viewDateKey: string;
  isManagerView: boolean;
  calendarConnected: boolean;
  gmailConnected: boolean;
  workspaceExtrasConnected: boolean;
  calendarActionMsg?: string | null;
  gmailActionMsg?: string | null;
  isRefreshing: boolean;
  refreshError: string | null;
  tasks: PlannerTask[];
  projectTasks?: ProjectTask[];
  clientMeetings?: ProjectMeeting[];
  clientBrief?: ClientBriefSummary;
  onRefreshBrief: () => void;
  onConnectCalendar: () => void;
  onDisconnectCalendar: () => void;
  onConnectGmail: () => void;
  onDisconnectGmail: () => void;
  onConnectWorkspaceExtras: () => void;
  onOpenSettings: () => void;
  onPromoteSuggestionToTop3: (item: SuggestedPriorityItem) => void;
  onPromoteProjectTaskToTop3?: (task: ProjectTask) => void;
  onOpenDeliverable?: (deliverable: ProjectDeliverable) => void;
  onOpenMeetings?: () => void;
  onOpenWorkspaceItems?: (clientId?: string) => void;
  onSaveMonthlyGoals: (goals: string[], title?: string) => void | Promise<void>;
}

const CARD_CLASS =
  'rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] p-5 shadow-[0_1px_3px_rgba(35,39,45,0.04)] dark:shadow-none';
const PRIMARY_BTN_CLASS =
  'bg-[#30465A] text-[#FFFFFF] border border-[#30465A] hover:bg-[#253747] dark:bg-[#496987] dark:border-[#496987] dark:hover:bg-[#3B5771] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]';
const SECONDARY_BTN_CLASS =
  'border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] text-[#23272D] dark:text-[#ECEFF2] hover:border-[#30465A] dark:hover:border-[#496987] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]';

export const MorningBriefSection: React.FC<MorningBriefSectionProps> = ({
  profile,
  brief,
  viewDateKey,
  isManagerView,
  calendarConnected,
  gmailConnected,
  workspaceExtrasConnected,
  calendarActionMsg,
  gmailActionMsg,
  isRefreshing,
  refreshError,
  tasks,
  projectTasks = [],
  clientMeetings = [],
  clientBrief,
  onRefreshBrief,
  onConnectCalendar,
  onDisconnectCalendar,
  onConnectGmail,
  onDisconnectGmail,
  onConnectWorkspaceExtras,
  onOpenSettings,
  onPromoteSuggestionToTop3,
  onPromoteProjectTaskToTop3,
  onOpenDeliverable,
  onOpenMeetings,
  onOpenWorkspaceItems,
  onSaveMonthlyGoals,
}) => {
  const hideContent = profile.hiddenSections?.includes('contentCalendar');
  const hideGoals = profile.hiddenSections?.includes('monthlyGoals');

  const goalsList =
    profile.monthlyGoals !== undefined ? profile.monthlyGoals : (brief?.monthlyGoals ?? []);
  const goalsHeading =
    (profile.monthlyGoalsTitle || '').trim() || brief?.monthlyGoalsTitle || 'Monthly goals';

  const [newGoalText, setNewGoalText] = React.useState('');
  const [editingGoalIdx, setEditingGoalIdx] = React.useState<number | null>(null);
  const [editingGoalText, setEditingGoalText] = React.useState('');
  const [isEditingGoalsTitle, setIsEditingGoalsTitle] = React.useState(false);
  const [goalsTitleDraft, setGoalsTitleDraft] = React.useState('');

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newGoalText.trim().slice(0, 240);
    if (!trimmed) return;
    const next = [...goalsList, trimmed].slice(0, 20);
    setNewGoalText('');
    void onSaveMonthlyGoals(next);
  };

  const handleStartEditGoal = (idx: number, current: string) => {
    setEditingGoalIdx(idx);
    setEditingGoalText(current);
  };

  const handleSaveEditGoal = (idx: number) => {
    const trimmed = editingGoalText.trim().slice(0, 240);
    if (!trimmed) {
      const next = goalsList.filter((_, i) => i !== idx);
      setEditingGoalIdx(null);
      setEditingGoalText('');
      void onSaveMonthlyGoals(next);
      return;
    }
    const next = goalsList.map((g, i) => (i === idx ? trimmed : g));
    setEditingGoalIdx(null);
    setEditingGoalText('');
    void onSaveMonthlyGoals(next);
  };

  const handleDeleteGoal = (idx: number) => {
    const next = goalsList.filter((_, i) => i !== idx);
    if (editingGoalIdx === idx) {
      setEditingGoalIdx(null);
      setEditingGoalText('');
    }
    void onSaveMonthlyGoals(next);
  };

  const handleStartEditTitle = () => {
    setGoalsTitleDraft(goalsHeading);
    setIsEditingGoalsTitle(true);
  };

  const handleSaveGoalsTitle = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = goalsTitleDraft.trim().slice(0, 80);
    setIsEditingGoalsTitle(false);
    void onSaveMonthlyGoals(goalsList, trimmed || 'Monthly goals');
  };

  const top3Personal = tasks.filter(
    (t) => t.isTop3 && (!t.top3Date || t.top3Date === viewDateKey)
  );
  const top3Project = projectTasks.filter(
    (pt) => pt.isTop3 && (!pt.top3Date || pt.top3Date === viewDateKey)
  );
  const top3CombinedCount = Math.min(3, top3Personal.length + top3Project.length);
  const top3Titles = new Set([
    ...top3Personal.map((t) => t.title.toLowerCase()),
    ...top3Project.map((pt) => pt.title.toLowerCase()),
  ]);

  const weather = brief?.weather;
  const lastRefreshed = brief?.lastRefreshed ?? {};

  const isCalendarActive = calendarConnected || brief?.calendarStatus === 'connected';
  const isGmailActive = gmailConnected || brief?.emailStatus === 'connected';

  const dayClientMeetings = clientMeetings.filter((m) => m.dateKey === viewDateKey);
  const googleEvents = brief?.events ?? [];

  const hasClientBriefActivity = Boolean(
    isManagerView &&
      clientBrief &&
      (clientBrief.upcomingProjects.length > 0 ||
        clientBrief.overdueProjectTasks.length > 0 ||
        clientBrief.upcomingProjectTasks.length > 0 ||
        clientBrief.pendingDeliverables.length > 0 ||
        clientBrief.upcomingMeetings.length > 0)
  );

  return (
    <section className="space-y-4" aria-label="Morning brief">
      {/* Brief Control & Source Refresh Timestamps */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FFFFFF] dark:bg-[#1D2127] border border-[#E1E4E7] dark:border-[#2D333C] rounded-xl px-4 py-3 shadow-[0_1px_3px_rgba(35,39,45,0.04)] dark:shadow-none">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5A626D] dark:text-[#A3ACB8]">
          <span className="px-2.5 py-0.5 rounded-md bg-[#23272D] text-[#FFFFFF] dark:bg-[#252A32] dark:text-[#ECEFF2] font-medium text-[11px] tracking-wide uppercase">
            {formatShortBadgeDate(viewDateKey)}
          </span>
          <span>Weather: {formatRelativeTimestamp(lastRefreshed.weather)}</span>
          <span aria-hidden="true">·</span>
          <span>
            Gmail:{' '}
            {isGmailActive ? formatRelativeTimestamp(lastRefreshed.gmail) || 'Connected' : 'Not connected'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Calendar:{' '}
            {isCalendarActive
              ? formatRelativeTimestamp(lastRefreshed.calendar) || 'Connected'
              : 'Not connected'}
          </span>
        </div>

        <button
          type="button"
          onClick={onRefreshBrief}
          disabled={isRefreshing}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 ${PRIMARY_BTN_CLASS}`}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>{isRefreshing ? 'Refreshing...' : 'Refresh brief'}</span>
        </button>
      </div>

      {refreshError && (
        <div className="rounded-xl border border-[#B91C1C]/30 bg-[#FEF2F2] dark:bg-[#2B1919] px-4 py-2.5 text-xs text-[#B91C1C] dark:text-[#F87171]">
          {refreshError}
        </div>
      )}

      {/* Two-column Morning Brief Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* LEFT COLUMN */}
        <div className="space-y-5">
          {/* 1. Weather Card */}
          <div className="rounded-xl p-5 bg-[#FFFFFF] dark:bg-[#1D2127] border border-[#E1E4E7] dark:border-[#2D333C] shadow-[0_1px_3px_rgba(35,39,45,0.04)] dark:shadow-none">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5">
                <p className="text-xs font-medium tracking-wide uppercase text-[#5A626D] dark:text-[#A3ACB8]">
                  Weather &amp; Daylight · {weather?.city || profile.city || 'Configure city'}
                </p>
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <span className="text-lg leading-none select-none" role="img" aria-label="Weather condition">
                    {weather?.emoji || '⛅'}
                  </span>
                  {weather?.tempC !== null && weather?.tempC !== undefined ? (
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-2xl font-semibold text-[#23272D] dark:text-[#ECEFF2] tabular-nums">
                        {weather.tempC}°C
                      </span>
                      <span className="text-sm font-medium text-[#23272D] dark:text-[#ECEFF2]">
                        — {weather.condition}
                      </span>
                    </div>
                  ) : (
                    <p className="text-base font-medium text-[#23272D] dark:text-[#ECEFF2]">
                      {weather?.condition || 'Loading weather...'}
                    </p>
                  )}
                </div>
                <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8] leading-relaxed pt-0.5">
                  {weather?.filmingNote ||
                    'Refreshing live weather and daylight conditions for your city.'}
                </p>
              </div>
              {!profile.city && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${SECONDARY_BTN_CLASS}`}
                >
                  Set city
                </button>
              )}
            </div>
          </div>

          {/* 2. Client Deadlines & Approvals (Owner Morning Brief summary) */}
          {hasClientBriefActivity && clientBrief && (
            <div className={CARD_CLASS}>
              <div className="flex items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-[#30465A] dark:text-[#7DA1C4]" />
                  <h2 className="text-base font-semibold text-[#23272D] dark:text-[#ECEFF2]">
                    Client deadlines &amp; approvals
                  </h2>
                </div>
                {onOpenWorkspaceItems && (
                  <button
                    type="button"
                    onClick={() => onOpenWorkspaceItems()}
                    className="text-xs font-medium text-[#30465A] dark:text-[#7DA1C4] hover:underline"
                  >
                    Manage items
                  </button>
                )}
              </div>

              <div className="space-y-2.5 text-sm">
                {clientBrief.overdueProjectTasks.map((pt) => {
                  const alreadyTop3 = pt.isTop3 || top3Titles.has(pt.title.toLowerCase());
                  const canPin = !alreadyTop3 && top3CombinedCount < 3 && Boolean(onPromoteProjectTaskToTop3);
                  return (
                    <div
                      key={`ov-${pt.id}`}
                      className="flex items-center justify-between gap-2.5 py-2 border-b border-[#E1E4E7] dark:border-[#2D333C] last:border-b-0"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[#23272D] dark:text-[#ECEFF2] truncate">
                          {pt.title}
                        </p>
                        <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">
                          Overdue · Due {pt.dueDate} ·{' '}
                          <button
                            type="button"
                            onClick={() => onOpenWorkspaceItems?.(pt.clientId)}
                            className="underline hover:text-[#30465A]"
                          >
                            {pt.projectName}
                          </button>
                        </p>
                      </div>
                      {onPromoteProjectTaskToTop3 && (
                        <button
                          type="button"
                          disabled={!canPin}
                          onClick={() => onPromoteProjectTaskToTop3(pt)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
                            alreadyTop3
                              ? 'bg-[#3B7A57]/12 text-[#3B7A57] dark:bg-[#3B7A57]/20 dark:text-[#66B588]'
                              : canPin
                                ? PRIMARY_BTN_CLASS
                                : 'bg-[#F7F6F2] dark:bg-[#252A32] border border-[#E1E4E7] dark:border-[#2D333C] text-[#5A626D] opacity-55 cursor-not-allowed'
                          }`}
                        >
                          {alreadyTop3 ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                          <span>{alreadyTop3 ? 'In Top 3' : 'Set Top 3'}</span>
                        </button>
                      )}
                    </div>
                  );
                })}

                {clientBrief.pendingDeliverables.map((del) => (
                  <div
                    key={`del-${del.id}`}
                    className="flex items-center justify-between gap-2.5 py-2 border-b border-[#E1E4E7] dark:border-[#2D333C] last:border-b-0"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[#23272D] dark:text-[#ECEFF2] truncate">
                        {del.title} (v{del.currentVersion})
                      </p>
                      <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                        <span
                          className={
                            del.status === 'changes_requested'
                              ? 'font-semibold text-[#B45309] dark:text-[#FBBF24]'
                              : 'font-semibold text-[#30465A] dark:text-[#7DA1C4]'
                          }
                        >
                          {del.status === 'changes_requested'
                            ? 'Changes requested'
                            : 'Awaiting client review'}
                        </span>{' '}
                        · {del.projectName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenDeliverable ? onOpenDeliverable(del) : onOpenWorkspaceItems?.(del.clientId)
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${SECONDARY_BTN_CLASS}`}
                    >
                      <span>Review</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  </div>
                ))}

                {clientBrief.upcomingProjects.map((proj) => (
                  <div
                    key={`proj-${proj.id}`}
                    className="flex items-center justify-between gap-2.5 py-2 border-b border-[#E1E4E7] dark:border-[#2D333C] last:border-b-0"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[#23272D] dark:text-[#ECEFF2] truncate">
                        {proj.name}
                      </p>
                      <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                        Project deadline {proj.deadline} · {proj.clientName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenWorkspaceItems?.(proj.clientId)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${SECONDARY_BTN_CLASS}`}
                    >
                      <span>Items</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  </div>
                ))}

                {clientBrief.upcomingProjectTasks.map((pt) => {
                  const alreadyTop3 = pt.isTop3 || top3Titles.has(pt.title.toLowerCase());
                  const canPin = !alreadyTop3 && top3CombinedCount < 3 && Boolean(onPromoteProjectTaskToTop3);
                  return (
                    <div
                      key={`up-${pt.id}`}
                      className="flex items-center justify-between gap-2.5 py-2 border-b border-[#E1E4E7] dark:border-[#2D333C] last:border-b-0"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[#23272D] dark:text-[#ECEFF2] truncate">
                          {pt.title}
                        </p>
                        <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                          Due {pt.dueDate} ·{' '}
                          <button
                            type="button"
                            onClick={() => onOpenWorkspaceItems?.(pt.clientId)}
                            className="underline hover:text-[#30465A]"
                          >
                            {pt.projectName}
                          </button>
                        </p>
                      </div>
                      {onPromoteProjectTaskToTop3 && (
                        <button
                          type="button"
                          disabled={!canPin}
                          onClick={() => onPromoteProjectTaskToTop3(pt)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
                            alreadyTop3
                              ? 'bg-[#3B7A57]/12 text-[#3B7A57] dark:bg-[#3B7A57]/20 dark:text-[#66B588]'
                              : canPin
                                ? PRIMARY_BTN_CLASS
                                : 'bg-[#F7F6F2] dark:bg-[#252A32] border border-[#E1E4E7] dark:border-[#2D333C] text-[#5A626D] opacity-55 cursor-not-allowed'
                          }`}
                        >
                          {alreadyTop3 ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                          <span>{alreadyTop3 ? 'In Top 3' : 'Set Top 3'}</span>
                        </button>
                      )}
                    </div>
                  );
                })}

                {clientBrief.upcomingMeetings.map((mt) => (
                  <div
                    key={`mt-${mt.id}`}
                    className="flex items-center justify-between gap-2.5 py-2 border-b border-[#E1E4E7] dark:border-[#2D333C] last:border-b-0"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[#23272D] dark:text-[#ECEFF2] truncate">
                        {mt.title}
                      </p>
                      <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                        Meeting {mt.dateKey}
                        {mt.timeLabel ? ` at ${mt.timeLabel}` : ''} · {mt.projectName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenMeetings?.()}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${SECONDARY_BTN_CLASS}`}
                    >
                      <span>Meetings</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. Today's Content (Optional) */}
          {!hideContent && (
            <div className={CARD_CLASS}>
              <div className="flex items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-[#30465A] dark:text-[#7DA1C4]" />
                  <h2 className="text-base font-semibold text-[#23272D] dark:text-[#ECEFF2]">
                    Today&apos;s content
                  </h2>
                </div>
                {brief?.contentStatus === 'connected' && (
                  <span
                    className={`px-2.5 py-0.5 rounded-md text-xs font-medium ${
                      brief.contentItems.some((c) => c.needsAttention)
                        ? 'bg-[#B45309]/12 text-[#B45309] dark:bg-[#B45309]/20 dark:text-[#FBBF24]'
                        : 'bg-[#3B7A57]/12 text-[#3B7A57] dark:bg-[#3B7A57]/20 dark:text-[#66B588]'
                    }`}
                  >
                    {brief.contentItems.some((c) => c.needsAttention)
                      ? 'Needs attention'
                      : 'All ready'}
                  </span>
                )}
              </div>

              {!profile.contentCalendarSheetUrl ? (
                <div className="flex flex-wrap items-center justify-between gap-3 py-1 text-sm text-[#5A626D] dark:text-[#A3ACB8]">
                  <span>Link a Google Sheet content calendar in Settings to view scheduled posts.</span>
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="text-xs font-medium text-[#30465A] dark:text-[#7DA1C4] hover:underline whitespace-nowrap shrink-0"
                  >
                    Configure sheet
                  </button>
                </div>
              ) : !workspaceExtrasConnected && brief?.contentStatus !== 'connected' ? (
                <div className="flex flex-wrap items-center justify-between gap-3 py-1 text-sm text-[#5A626D] dark:text-[#A3ACB8]">
                  <span>Google Sheets read access is not connected yet.</span>
                  <button
                    type="button"
                    onClick={onConnectWorkspaceExtras}
                    className="text-xs font-medium text-[#30465A] dark:text-[#7DA1C4] hover:underline whitespace-nowrap shrink-0"
                  >
                    Connect Sheets
                  </button>
                </div>
              ) : brief?.contentItems && brief.contentItems.length > 0 ? (
                <div className="space-y-3">
                  {brief.contentSummary && (
                    <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">{brief.contentSummary}</p>
                  )}
                  <ul className="divide-y divide-[#E1E4E7] dark:divide-[#2D333C]">
                    {brief.contentItems.map((item, idx) => (
                      <li key={`${item.title}-${idx}`} className="py-2.5 first:pt-0 last:pb-0">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#23272D] dark:text-[#ECEFF2]">
                              {item.title}
                              {item.format ? (
                                <span className="font-normal text-[#5A626D] dark:text-[#A3ACB8]">
                                  {' '}
                                  — {item.format}
                                </span>
                              ) : null}
                            </p>
                            <p className="mt-1 text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                              Visuals: {item.visualStatus || '—'} · Caption: {item.captionStatus || '—'}
                              {item.assignee ? ` · Assigned: ${item.assignee}` : ''}
                            </p>
                            {item.note && (
                              <p className="mt-1 text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                                {item.note}
                              </p>
                            )}
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap shrink-0 ${
                              item.needsAttention
                                ? 'bg-[#B45309]/12 text-[#B45309] dark:bg-[#B45309]/20 dark:text-[#FBBF24]'
                                : 'bg-[#3B7A57]/12 text-[#3B7A57] dark:bg-[#3B7A57]/20 dark:text-[#66B588]'
                            }`}
                          >
                            {item.needsAttention ? 'Check' : 'Ready'}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8]">
                  {brief?.contentSummary || 'No posts scheduled for today.'}
                </p>
              )}
            </div>
          )}

          {/* 4. Emails to Handle (Independent Gmail Read-only Card) */}
          <div className={CARD_CLASS}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#30465A] dark:text-[#7DA1C4]" />
                <h2 className="text-base font-semibold text-[#23272D] dark:text-[#ECEFF2]">
                  Emails to handle
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={`text-xs font-medium ${
                    isGmailActive && (brief?.emails.length ?? 0) > 0
                      ? 'px-2 py-0.5 rounded-md bg-[#B45309]/12 text-[#B45309] dark:bg-[#B45309]/20 dark:text-[#FBBF24]'
                      : 'text-[#5A626D] dark:text-[#A3ACB8]'
                  }`}
                >
                  {isGmailActive
                    ? `Read-only · ${brief?.emails.length ?? 0} actionable`
                    : 'Not connected'}
                </span>

                {isGmailActive && (
                  <>
                    <button
                      type="button"
                      onClick={onConnectGmail}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium ${SECONDARY_BTN_CLASS}`}
                    >
                      Reconnect
                    </button>
                    <button
                      type="button"
                      onClick={onDisconnectGmail}
                      title="Disconnect Gmail"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-[#5A626D] dark:text-[#A3ACB8] hover:text-[#B91C1C] dark:hover:text-[#F87171]"
                    >
                      <Unplug className="w-3 h-3" />
                      <span>Disconnect</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {gmailActionMsg && (
              <p className="mb-2 text-xs text-[#B91C1C] dark:text-[#F87171]">{gmailActionMsg}</p>
            )}

            {!isGmailActive ? (
              <div className="flex flex-wrap items-center justify-between gap-3 py-1 text-sm text-[#5A626D] dark:text-[#A3ACB8]">
                <span>Connect Gmail (read-only) to review threads that need a reply.</span>
                <button
                  type="button"
                  onClick={onConnectGmail}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${PRIMARY_BTN_CLASS}`}
                >
                  Connect Gmail
                </button>
              </div>
            ) : (brief?.emails.length ?? 0) === 0 && !brief?.coldOutreachSummary ? (
              <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8]">Inbox is calm today.</p>
            ) : (
              <div className="space-y-3">
                {!brief || brief.emails.length === 0 ? (
                  <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8]">Inbox is calm today.</p>
                ) : (
                  <ul className="divide-y divide-[#E1E4E7] dark:divide-[#2D333C]">
                    {brief.emails.map((email) => {
                      const safeUrl = sanitizeExternalUrl(email.sourceUrl);
                      return (
                        <li key={email.threadId} className="py-3 first:pt-0 last:pb-0">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span className="text-sm font-semibold text-[#23272D] dark:text-[#ECEFF2]">
                                  {email.sender}
                                </span>
                                <span aria-hidden="true" className="text-[#5A626D]">
                                  —
                                </span>
                                <span className="text-sm text-[#23272D] dark:text-[#ECEFF2]">
                                  {email.subject}
                                </span>
                              </div>
                              <p className="mt-1 text-xs text-[#5A626D] dark:text-[#A3ACB8] leading-relaxed">
                                {email.summary}
                              </p>
                            </div>

                            <div className="flex flex-col items-end gap-1 shrink-0">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase tracking-wide ${
                                  email.priority === 'high'
                                    ? 'bg-[#B91C1C]/12 text-[#B91C1C] dark:bg-[#B91C1C]/20 dark:text-[#F87171]'
                                    : 'bg-[#F7F6F2] text-[#23272D] dark:bg-[#252A32] dark:text-[#ECEFF2] border border-[#E1E4E7] dark:border-[#2D333C]'
                                }`}
                              >
                                {email.actionTag}
                              </span>
                              {safeUrl && (
                                <a
                                  href={safeUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#30465A] dark:text-[#7DA1C4] hover:underline"
                                >
                                  <span>Open</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {brief?.coldOutreachSummary && (
                  <p className="pt-2 border-t border-[#E1E4E7] dark:border-[#2D333C] text-xs italic text-[#5A626D] dark:text-[#A3ACB8]">
                    {brief.coldOutreachSummary}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Your Day, Suggested Priorities, Monthly Goals */}
        <div className="space-y-5">
          {/* 5. Your Day (Independent Google Calendar + Petal & Plan Meetings) */}
          <div className={CARD_CLASS}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#30465A] dark:text-[#7DA1C4]" />
                <h2 className="text-base font-semibold text-[#23272D] dark:text-[#ECEFF2]">
                  Your day
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={`text-xs font-medium ${
                    isCalendarActive && (googleEvents.length > 0 || dayClientMeetings.length > 0)
                      ? 'px-2 py-0.5 rounded-md bg-[#3B7A57]/12 text-[#3B7A57] dark:bg-[#3B7A57]/20 dark:text-[#66B588]'
                      : 'text-[#5A626D] dark:text-[#A3ACB8]'
                  }`}
                >
                  {isCalendarActive
                    ? `${googleEvents.length + dayClientMeetings.length} event${
                        googleEvents.length + dayClientMeetings.length === 1 ? '' : 's'
                      }`
                    : dayClientMeetings.length > 0
                      ? `${dayClientMeetings.length} scheduled meeting${
                          dayClientMeetings.length === 1 ? '' : 's'
                        }`
                      : 'Not connected'}
                </span>

                {isCalendarActive && (
                  <>
                    <button
                      type="button"
                      onClick={onConnectCalendar}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium ${SECONDARY_BTN_CLASS}`}
                    >
                      Reconnect
                    </button>
                    <button
                      type="button"
                      onClick={onDisconnectCalendar}
                      title="Disconnect Google Calendar"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-[#5A626D] dark:text-[#A3ACB8] hover:text-[#B91C1C] dark:hover:text-[#F87171]"
                    >
                      <Unplug className="w-3 h-3" />
                      <span>Disconnect</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {calendarActionMsg && (
              <p className="mb-2 text-xs text-[#B91C1C] dark:text-[#F87171]">{calendarActionMsg}</p>
            )}

            <div className="space-y-3">
              {/* Petal & Plan client meetings always remain visible regardless of Google Calendar connection */}
              {dayClientMeetings.length > 0 && (
                <ul className="divide-y divide-[#E1E4E7] dark:divide-[#2D333C]">
                  {dayClientMeetings.map((mt) => {
                    const safeMeetLink = sanitizeExternalUrl(mt.meetingLink);
                    return (
                      <li key={`cm-${mt.id}`} className="py-2.5 first:pt-0 last:pb-0 flex items-start gap-4">
                        <span className="w-20 shrink-0 font-mono-tabular text-xs font-medium text-[#30465A] dark:text-[#7DA1C4] pt-0.5 border-r border-[#E1E4E7] dark:border-[#2D333C] pr-3">
                          {mt.timeLabel || 'Time TBA'}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-medium text-[#23272D] dark:text-[#ECEFF2]">
                              {mt.title}
                            </p>
                            {safeMeetLink && (
                              <a
                                href={safeMeetLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-medium text-[#30465A] dark:text-[#7DA1C4] hover:underline shrink-0"
                              >
                                <span>Join</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                            Workspace · {mt.projectName}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {!isCalendarActive ? (
                <div className="flex flex-wrap items-center justify-between gap-3 py-1 text-sm text-[#5A626D] dark:text-[#A3ACB8] border-t border-[#E1E4E7] dark:border-[#2D333C] first:border-t-0 first:pt-0 pt-3">
                  <span>Connect Google Calendar to show your calendar events alongside workspace meetings.</span>
                  <button
                    type="button"
                    onClick={onConnectCalendar}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${PRIMARY_BTN_CLASS}`}
                  >
                    Connect Calendar
                  </button>
                </div>
              ) : googleEvents.length === 0 ? (
                dayClientMeetings.length === 0 && (
                  <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8]">
                    No calls or events scheduled today.
                  </p>
                )
              ) : (
                <ul className="divide-y divide-[#E1E4E7] dark:divide-[#2D333C] border-t border-[#E1E4E7] dark:border-[#2D333C] first:border-t-0 first:pt-0 pt-2">
                  {googleEvents.map((ev) => {
                    const safeCalLink = sanitizeExternalUrl(ev.htmlLink);
                    return (
                      <li key={ev.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start gap-4">
                        <span className="w-20 shrink-0 font-mono-tabular text-xs font-medium text-[#30465A] dark:text-[#7DA1C4] pt-0.5 border-r border-[#E1E4E7] dark:border-[#2D333C] pr-3">
                          {ev.timeLabel || 'Time TBA'}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-medium text-[#23272D] dark:text-[#ECEFF2]">
                              {ev.title}
                            </p>
                            {safeCalLink && (
                              <a
                                href={safeCalLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs text-[#30465A] dark:text-[#7DA1C4] hover:underline shrink-0 p-0.5"
                                aria-label={`Open ${ev.title} in Google Calendar`}
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                          {ev.prepNote && (
                            <p className="mt-0.5 text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                              {ev.prepNote}
                            </p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          {/* 6. Suggested Priorities */}
          <div className={CARD_CLASS}>
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#30465A] dark:text-[#7DA1C4]" />
                <h2 className="text-base font-semibold text-[#23272D] dark:text-[#ECEFF2]">
                  Suggested priorities
                </h2>
              </div>
              <span className="text-xs text-[#5A626D] dark:text-[#A3ACB8] tabular-nums">
                {top3CombinedCount}/3 in Top 3
              </span>
            </div>

            {!brief?.suggestedPriorities || brief.suggestedPriorities.length === 0 ? (
              <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8]">
                Add tasks or connect Gmail, then refresh your brief to see suggested priorities.
              </p>
            ) : (
              <ul className="divide-y divide-[#E1E4E7] dark:divide-[#2D333C]">
                {brief.suggestedPriorities.map((item) => {
                  const alreadyTop3 = top3Titles.has(item.title.toLowerCase());
                  const canAdd = !alreadyTop3 && top3CombinedCount < 3;
                  return (
                    <li
                      key={item.id}
                      className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#23272D] dark:text-[#ECEFF2]">
                          {item.title}
                        </p>
                        <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                          <span
                            className={`font-semibold uppercase ${
                              item.priority === 'high'
                                ? 'text-[#B91C1C] dark:text-[#F87171]'
                                : item.priority === 'medium'
                                  ? 'text-[#B45309] dark:text-[#FBBF24]'
                                  : 'text-[#5A626D] dark:text-[#A3ACB8]'
                            }`}
                          >
                            {item.priority}
                          </span>{' '}
                          · {item.source}
                          {item.reason ? ` · ${item.reason}` : ''}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={!canAdd}
                        onClick={() => onPromoteSuggestionToTop3(item)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                          alreadyTop3
                            ? 'bg-[#3B7A57]/12 text-[#3B7A57] dark:bg-[#3B7A57]/20 dark:text-[#66B588]'
                            : canAdd
                              ? PRIMARY_BTN_CLASS
                              : 'bg-[#F7F6F2] dark:bg-[#252A32] border border-[#E1E4E7] dark:border-[#2D333C] text-[#5A626D] opacity-55 cursor-not-allowed'
                        }`}
                      >
                        {alreadyTop3 ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>In Top 3</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3 h-3" />
                            <span>Set Top 3</span>
                          </>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* 7. Monthly Goals (Directly Editable) */}
          {!hideGoals && (
            <div className={CARD_CLASS}>
              <div className="flex items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <Target className="w-4 h-4 text-[#30465A] dark:text-[#7DA1C4] shrink-0" />
                  {isEditingGoalsTitle ? (
                    <form onSubmit={handleSaveGoalsTitle} className="flex items-center gap-1.5 flex-1 min-w-0">
                      <input
                        type="text"
                        maxLength={80}
                        autoFocus
                        value={goalsTitleDraft}
                        onChange={(e) => setGoalsTitleDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') setIsEditingGoalsTitle(false);
                        }}
                        placeholder="Monthly goals"
                        aria-label="Monthly goals section title"
                        className="w-full max-w-[220px] rounded-md border border-[#D4D8DD] dark:border-[#373E49] bg-[#F7F6F2] dark:bg-[#252A32] px-2 py-0.5 text-sm font-semibold text-[#23272D] dark:text-[#ECEFF2] focus:outline-none focus:border-[#30465A] dark:focus:border-[#7DA1C4]"
                      />
                      <button
                        type="submit"
                        aria-label="Save title"
                        className="p-1 rounded text-[#30465A] dark:text-[#7DA1C4] hover:bg-[#F7F6F2] dark:hover:bg-[#252A32]"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEditingGoalsTitle(false)}
                        aria-label="Cancel editing title"
                        className="p-1 rounded text-[#5A626D] dark:text-[#A3ACB8] hover:bg-[#F7F6F2] dark:hover:bg-[#252A32]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  ) : (
                    <div className="flex items-center gap-1.5 min-w-0">
                      <h2 className="text-base font-semibold text-[#23272D] dark:text-[#ECEFF2] truncate">
                        {goalsHeading}
                      </h2>
                      <button
                        type="button"
                        onClick={handleStartEditTitle}
                        title="Rename heading"
                        aria-label="Rename monthly goals heading"
                        className="p-1 rounded text-[#5A626D] dark:text-[#A3ACB8] hover:text-[#30465A] dark:hover:text-[#ECEFF2] hover:bg-[#F7F6F2] dark:hover:bg-[#252A32] transition-colors shrink-0"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
                <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8] shrink-0">
                  {goalsList.length > 0
                    ? `${goalsList.length} ${goalsList.length === 1 ? 'goal' : 'goals'}`
                    : 'Editable'}
                </span>
              </div>

              {goalsList.length > 0 ? (
                <ol className="space-y-2">
                  {goalsList.map((goal, idx) => (
                    <li
                      key={`${idx}-${goal.slice(0, 16)}`}
                      className="group flex items-start gap-2.5 text-sm text-[#23272D] dark:text-[#ECEFF2]"
                    >
                      <span className="font-mono-tabular text-xs font-semibold text-[#30465A] dark:text-[#7DA1C4] w-4 pt-0.5 shrink-0 tabular-nums">
                        {idx + 1}
                      </span>
                      {editingGoalIdx === idx ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleSaveEditGoal(idx);
                          }}
                          className="flex items-center gap-1.5 flex-1 min-w-0"
                        >
                          <input
                            type="text"
                            maxLength={240}
                            autoFocus
                            value={editingGoalText}
                            onChange={(e) => setEditingGoalText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') {
                                setEditingGoalIdx(null);
                                setEditingGoalText('');
                              }
                            }}
                            aria-label={`Edit goal ${idx + 1}`}
                            className="flex-1 min-w-0 rounded-md border border-[#D4D8DD] dark:border-[#373E49] bg-[#F7F6F2] dark:bg-[#252A32] px-2.5 py-1 text-sm text-[#23272D] dark:text-[#ECEFF2] focus:outline-none focus:border-[#30465A] dark:focus:border-[#7DA1C4]"
                          />
                          <button
                            type="submit"
                            aria-label="Save goal"
                            className="p-1 rounded text-[#30465A] dark:text-[#7DA1C4] hover:bg-[#F7F6F2] dark:hover:bg-[#252A32]"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingGoalIdx(null);
                              setEditingGoalText('');
                            }}
                            aria-label="Cancel edit"
                            className="p-1 rounded text-[#5A626D] dark:text-[#A3ACB8] hover:bg-[#F7F6F2] dark:hover:bg-[#252A32]"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </form>
                      ) : (
                        <>
                          <span className="flex-1 leading-relaxed break-words">{goal}</span>
                          <div className="flex items-center gap-0.5 shrink-0 opacity-75 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() => handleStartEditGoal(idx, goal)}
                              aria-label={`Edit goal ${idx + 1}`}
                              className="p-1 rounded text-[#5A626D] dark:text-[#A3ACB8] hover:text-[#30465A] dark:hover:text-[#ECEFF2] hover:bg-[#F7F6F2] dark:hover:bg-[#252A32]"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteGoal(idx)}
                              aria-label={`Delete goal ${idx + 1}`}
                              className="p-1 rounded text-[#5A626D] dark:text-[#A3ACB8] hover:text-[#B91C1C] dark:hover:text-[#F87171] hover:bg-[#F7F6F2] dark:hover:bg-[#252A32]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8]">
                  Add your monthly goals below — no Google connection needed.
                </p>
              )}

              {goalsList.length < 20 && (
                <form onSubmit={handleAddGoal} className="mt-3 flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={240}
                    value={newGoalText}
                    onChange={(e) => setNewGoalText(e.target.value)}
                    placeholder="Add a monthly goal..."
                    aria-label="Add a monthly goal"
                    className="flex-1 min-w-0 rounded-lg border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] px-3 py-1.5 text-sm text-[#23272D] dark:text-[#ECEFF2] placeholder:text-[#5A626D]/70 dark:placeholder:text-[#A3ACB8]/60 focus:outline-none focus:border-[#30465A] dark:focus:border-[#7DA1C4]"
                  />
                  <button
                    type="submit"
                    disabled={!newGoalText.trim()}
                    className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${PRIMARY_BTN_CLASS}`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
