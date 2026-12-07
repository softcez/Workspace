import React, { useMemo } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  FileText,
  Flag,
  FolderKanban,
  FolderOpen,
  Sparkles,
} from 'lucide-react';
import {
  ClientProject,
  ClientWorkspace,
  OnboardingDocument,
  ProjectDeliverable,
  ProjectMeeting,
  ProjectReport,
  ProjectTask,
  ProjectUpdate,
} from '../types';
import { sanitizeExternalUrl } from '../utils/url';

interface ClientOverviewSectionProps {
  workspace: ClientWorkspace | null;
  onboardingDocs: OnboardingDocument[];
  projects: ClientProject[];
  tasks: ProjectTask[];
  deliverables: ProjectDeliverable[];
  updates: ProjectUpdate[];
  meetings: ProjectMeeting[];
  reports: ProjectReport[];
  todayKey: string;
  isManagerView: boolean;
  onOpenOnboarding: () => void;
  onToggleClientTask: (task: ProjectTask) => Promise<void>;
  onOpenDeliverable: (deliverable: ProjectDeliverable) => void;
  onOpenMeetings: () => void;
  onOpenReport: (reportId: string) => void;
  onOpenWorkspaceItems?: () => void;
  onOpenClients?: () => void;
}

const CARD_CLASS =
  'rounded-2xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] p-5 shadow-[0_1px_3px_rgba(35,39,45,0.04)] dark:shadow-none';
const PRIMARY_BTN_CLASS =
  'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#30465A] text-white border border-[#30465A] hover:bg-[#253747] dark:bg-[#496987] dark:border-[#496987] dark:hover:bg-[#3B5771] text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]';

export const ClientOverviewSection: React.FC<ClientOverviewSectionProps> = ({
  workspace,
  onboardingDocs,
  projects,
  tasks,
  deliverables,
  updates,
  meetings,
  reports,
  todayKey,
  isManagerView,
  onOpenOnboarding,
  onToggleClientTask,
  onOpenDeliverable,
  onOpenMeetings,
  onOpenReport,
  onOpenWorkspaceItems,
  onOpenClients,
}) => {
  const publishedDocs = useMemo(
    () => onboardingDocs.filter((d) => d.published),
    [onboardingDocs]
  );

  // Deliverables awaiting client feedback/approval
  const deliverablesNeedingReview = useMemo(
    () =>
      deliverables.filter(
        (d) =>
          d.visibleToClient &&
          (d.status === 'ready_for_review' || d.status === 'changes_requested')
      ),
    [deliverables]
  );

  // Open tasks specifically assigned to the client
  const clientAssignedTasks = useMemo(
    () =>
      tasks.filter(
        (t) => t.visibleToClient && t.assignedToClient === true && !t.completed
      ),
    [tasks]
  );

  // Next incomplete shared milestone sorted by dueDate
  const nextMilestone = useMemo(() => {
    const candidates = updates
      .filter((u) => u.visibleToClient && u.kind === 'milestone' && !u.completed)
      .sort((a, b) => (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99'));
    return candidates[0] ?? null;
  }, [updates]);

  // Next upcoming shared meeting
  const nextMeeting = useMemo(() => {
    const candidates = meetings
      .filter((m) => m.visibleToClient && m.dateKey >= todayKey)
      .sort((a, b) => `${a.dateKey} ${a.timeLabel}`.localeCompare(`${b.dateKey} ${b.timeLabel}`));
    return candidates[0] ?? null;
  }, [meetings, todayKey]);

  // Newest published report
  const latestReport = useMemo(() => {
    const candidates = reports
      .filter((r) => r.visibleToClient && r.status === 'published')
      .sort((a, b) =>
        (b.publishedAt || b.dateTo).localeCompare(a.publishedAt || a.dateTo)
      );
    return candidates[0] ?? null;
  }, [reports]);

  const safeContentHubUrl = sanitizeExternalUrl(workspace?.contentHubUrl || '');
  const onboardingActive = Boolean(workspace?.onboardingActive);
  const attentionCount = deliverablesNeedingReview.length + clientAssignedTasks.length;

  const hasAnyWorkspaceContent = Boolean(
    workspace ||
      projects.length > 0 ||
      publishedDocs.length > 0 ||
      deliverablesNeedingReview.length > 0 ||
      clientAssignedTasks.length > 0 ||
      nextMilestone ||
      nextMeeting ||
      latestReport ||
      safeContentHubUrl
  );

  if (!hasAnyWorkspaceContent) {
    return (
      <section aria-label="Client Overview" className="space-y-3">
        <div className={`${CARD_CLASS} flex flex-wrap items-center justify-between gap-4`}>
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wider text-[#30465A] dark:text-[#9DB6CE]">
              Client Overview
            </p>
            <h2 className="text-xl font-semibold text-[#23272D] dark:text-[#ECEFF2]">
              {isManagerView ? 'Set up a client workspace' : 'Your shared workspace'}
            </h2>
            <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8]">
              {isManagerView
                ? 'Add a client workspace and login account to manage onboarding docs, shared milestones, meetings, billing, and reports here.'
                : 'Shared onboarding documents, deliverables awaiting your feedback, upcoming meetings, and progress reports will appear here once published.'}
            </p>
          </div>
          {isManagerView && onOpenClients && (
            <button type="button" onClick={onOpenClients} className={PRIMARY_BTN_CLASS}>
              <span>Manage clients</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </section>
    );
  }

  const startHereCard = (
    <div
      key="start-here"
      className={`${CARD_CLASS} flex flex-col justify-between gap-4 border-[#30465A]/30 dark:border-[#496987]/45`}
    >
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#30465A] dark:text-[#9DB6CE]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Start Here</span>
          </div>
          {publishedDocs.length > 0 && (
            <span className="px-2 py-0.5 rounded-md bg-[#F7F6F2] dark:bg-[#252A32] border border-[#E1E4E7] dark:border-[#2D333C] text-[11px] font-medium text-[#5A626D] dark:text-[#A3ACB8]">
              {publishedDocs.length} doc{publishedDocs.length === 1 ? '' : 's'}
            </span>
          )}
        </div>
        <h3 className="text-lg font-semibold text-[#23272D] dark:text-[#ECEFF2]">
          {workspace?.name ? `Welcome to ${workspace.name}` : 'Client Onboarding'}
        </h3>
        <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8] leading-relaxed">
          {workspace?.onboardingIntro?.trim() ||
            'Review your welcome packet, service agreement, and project scope documents to get oriented.'}
        </p>
      </div>
      <div>
        <button type="button" onClick={onOpenOnboarding} className={PRIMARY_BTN_CLASS}>
          <BookOpen className="w-3.5 h-3.5" />
          <span>View onboarding documents</span>
        </button>
      </div>
    </div>
  );

  const needsAttentionCard = (
    <div key="needs-attention" className={`${CARD_CLASS} flex flex-col justify-between gap-4`}>
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#B45309] dark:text-[#FBBF24]">
            <FileCheck2 className="w-3.5 h-3.5" />
            <span>Needs Your Attention</span>
          </div>
          <span
            className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${
              attentionCount > 0
                ? 'bg-[#B45309]/10 text-[#B45309] dark:bg-[#F59E0B]/15 dark:text-[#FBBF24]'
                : 'bg-[#3B7A57]/12 text-[#3B7A57] dark:bg-[#66B588]/15 dark:text-[#66B588]'
            }`}
          >
            {attentionCount > 0 ? `${attentionCount} open` : 'All caught up'}
          </span>
        </div>

        {attentionCount === 0 ? (
          <div className="flex items-start gap-2 text-sm text-[#5A626D] dark:text-[#A3ACB8]">
            <CheckCircle2 className="w-4 h-4 text-[#3B7A57] dark:text-[#66B588] shrink-0 mt-0.5" />
            <p>No deliverables waiting for feedback or open client actions right now.</p>
          </div>
        ) : (
          <ul className="space-y-2">
            {deliverablesNeedingReview.slice(0, 4).map((del) => (
              <li key={del.id}>
                <button
                  type="button"
                  onClick={() => onOpenDeliverable(del)}
                  className="w-full text-left rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] hover:border-[#30465A] px-3 py-2 transition-colors flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#23272D] dark:text-[#ECEFF2] truncate">
                      {del.title} (v{del.currentVersion})
                    </p>
                    <p className="text-[11px] text-[#5A626D] dark:text-[#A3ACB8] truncate">
                      {del.projectName} ·{' '}
                      {del.status === 'changes_requested'
                        ? 'Feedback logged'
                        : 'Awaiting review'}
                    </p>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-[#30465A] dark:text-[#9DB6CE] shrink-0" />
                </button>
              </li>
            ))}
            {clientAssignedTasks.slice(0, 4).map((task) => (
              <li key={task.id}>
                <button
                  type="button"
                  onClick={() => void onToggleClientTask(task)}
                  className="w-full text-left rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] hover:border-[#30465A] px-3 py-2 transition-colors flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#23272D] dark:text-[#ECEFF2] truncate">
                      Action: {task.title}
                    </p>
                    <p className="text-[11px] text-[#5A626D] dark:text-[#A3ACB8] truncate">
                      {task.projectName}
                      {task.dueDate ? ` · Due ${task.dueDate}` : ''} · Click to mark complete
                    </p>
                  </div>
                  <CheckCircle2 className="w-4 h-4 text-[#30465A] dark:text-[#9DB6CE] shrink-0" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {!onboardingActive && publishedDocs.length > 0 && (
        <div className="pt-2 border-t border-[#E1E4E7] dark:border-[#2D333C]">
          <button
            type="button"
            onClick={onOpenOnboarding}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#30465A] dark:text-[#9DB6CE] hover:underline"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>View onboarding documents ({publishedDocs.length})</span>
          </button>
        </div>
      )}
    </div>
  );

  const safeJoinLink = nextMeeting ? sanitizeExternalUrl(nextMeeting.meetingLink) : '';

  return (
    <section aria-label="Client Overview" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[#30465A] dark:text-[#9DB6CE]">
            Client Overview
          </p>
          <h2 className="text-2xl font-semibold text-[#23272D] dark:text-[#ECEFF2]">
            {workspace?.name || 'Shared Workspace Snapshot'}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!onboardingActive && (
            <button
              type="button"
              onClick={onOpenOnboarding}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] text-xs font-medium text-[#23272D] dark:text-[#ECEFF2] hover:border-[#30465A] transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#30465A] dark:text-[#9DB6CE]" />
              <span>View onboarding documents</span>
            </button>
          )}
          {safeContentHubUrl && (
            <a
              href={safeContentHubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] text-xs font-medium text-[#23272D] dark:text-[#ECEFF2] hover:border-[#30465A] transition-colors"
            >
              <FolderOpen className="w-3.5 h-3.5 text-[#30465A] dark:text-[#9DB6CE]" />
              <span>Open Content Hub</span>
              <ExternalLink className="w-3 h-3 text-[#5A626D]" />
            </a>
          )}
          {isManagerView && workspace && onOpenWorkspaceItems && (
            <button
              type="button"
              onClick={onOpenWorkspaceItems}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] text-xs font-medium text-[#23272D] dark:text-[#ECEFF2] hover:border-[#30465A] transition-colors"
            >
              <FolderKanban className="w-3.5 h-3.5 text-[#30465A] dark:text-[#9DB6CE]" />
              <span>Manage items</span>
            </button>
          )}
        </div>
      </div>

      {/* Primary Row: Dynamic ordering between Start Here & Needs Your Attention */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {onboardingActive ? (
          <>
            {startHereCard}
            {needsAttentionCard}
          </>
        ) : (
          <>
            {needsAttentionCard}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Next Milestone */}
              <div className={`${CARD_CLASS} flex flex-col justify-between gap-3`}>
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#30465A] dark:text-[#9DB6CE]">
                    <Flag className="w-3.5 h-3.5" />
                    <span>Next Milestone</span>
                  </div>
                  {nextMilestone ? (
                    <>
                      <p className="text-base font-semibold text-[#23272D] dark:text-[#ECEFF2]">
                        {nextMilestone.title}
                      </p>
                      <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                        {nextMilestone.projectName}
                        {nextMilestone.dueDate ? ` · Due ${nextMilestone.dueDate}` : ''}
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                      No upcoming milestones scheduled.
                    </p>
                  )}
                </div>
                {isManagerView && onOpenWorkspaceItems && (
                  <button
                    type="button"
                    onClick={onOpenWorkspaceItems}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#30465A] dark:text-[#9DB6CE] hover:underline self-start"
                  >
                    <span>Manage milestones</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Next Meeting */}
              <div className={`${CARD_CLASS} flex flex-col justify-between gap-3`}>
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#30465A] dark:text-[#9DB6CE]">
                    <CalendarDays className="w-3.5 h-3.5" />
                    <span>Next Meeting</span>
                  </div>
                  {nextMeeting ? (
                    <>
                      <p className="text-base font-semibold text-[#23272D] dark:text-[#ECEFF2]">
                        {nextMeeting.title}
                      </p>
                      <p className="text-xs font-mono-tabular text-[#30465A] dark:text-[#9DB6CE]">
                        {nextMeeting.dateKey}
                        {nextMeeting.timeLabel ? ` · ${nextMeeting.timeLabel}` : ''}
                      </p>
                      {(nextMeeting.agenda || nextMeeting.summaryNotes) && (
                        <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8] line-clamp-2">
                          {nextMeeting.agenda || nextMeeting.summaryNotes}
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                      No upcoming meetings scheduled.
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {safeJoinLink && (
                    <a
                      href={safeJoinLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#30465A] dark:text-[#9DB6CE] hover:underline"
                    >
                      <span>Join call</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={onOpenMeetings}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#5A626D] hover:text-[#23272D] dark:text-[#A3ACB8] dark:hover:text-[#ECEFF2]"
                  >
                    <span>All meetings</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Secondary Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
        {onboardingActive && (
          <>
            <div className={`${CARD_CLASS} flex flex-col justify-between gap-3`}>
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#30465A] dark:text-[#9DB6CE]">
                  <Flag className="w-3.5 h-3.5" />
                  <span>Next Milestone</span>
                </div>
                {nextMilestone ? (
                  <>
                    <p className="text-base font-semibold text-[#23272D] dark:text-[#ECEFF2]">
                      {nextMilestone.title}
                    </p>
                    <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                      {nextMilestone.projectName}
                      {nextMilestone.dueDate ? ` · Due ${nextMilestone.dueDate}` : ''}
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                    No upcoming milestones scheduled.
                  </p>
                )}
              </div>
              {isManagerView && onOpenWorkspaceItems && (
                <button
                  type="button"
                  onClick={onOpenWorkspaceItems}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#30465A] dark:text-[#9DB6CE] hover:underline self-start"
                >
                  <span>Manage milestones</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className={`${CARD_CLASS} flex flex-col justify-between gap-3`}>
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#30465A] dark:text-[#9DB6CE]">
                  <CalendarDays className="w-3.5 h-3.5" />
                  <span>Next Meeting</span>
                </div>
                {nextMeeting ? (
                  <>
                    <p className="text-base font-semibold text-[#23272D] dark:text-[#ECEFF2]">
                      {nextMeeting.title}
                    </p>
                    <p className="text-xs font-mono-tabular text-[#30465A] dark:text-[#9DB6CE]">
                      {nextMeeting.dateKey}
                      {nextMeeting.timeLabel ? ` · ${nextMeeting.timeLabel}` : ''}
                    </p>
                    {(nextMeeting.agenda || nextMeeting.summaryNotes) && (
                      <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8] line-clamp-2">
                        {nextMeeting.agenda || nextMeeting.summaryNotes}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                    No upcoming meetings scheduled.
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {safeJoinLink && (
                  <a
                    href={safeJoinLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#30465A] dark:text-[#9DB6CE] hover:underline"
                  >
                    <span>Join call</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={onOpenMeetings}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#5A626D] hover:text-[#23272D] dark:text-[#A3ACB8] dark:hover:text-[#ECEFF2]"
                >
                  <span>All meetings</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </>
        )}

        {/* Latest Report Card */}
        <div
          className={`${CARD_CLASS} flex flex-col justify-between gap-3 ${
            !onboardingActive ? 'md:col-span-3' : ''
          }`}
        >
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#30465A] dark:text-[#9DB6CE]">
              <FileText className="w-3.5 h-3.5" />
              <span>Latest Report</span>
            </div>
            {latestReport ? (
              <>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-base font-semibold text-[#23272D] dark:text-[#ECEFF2]">
                    {latestReport.title}
                  </p>
                  <span className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                    {latestReport.dateFrom} to {latestReport.dateTo}
                  </span>
                </div>
                {latestReport.aiSummary && (
                  <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8] line-clamp-2 leading-relaxed">
                    {latestReport.aiSummary}
                  </p>
                )}
              </>
            ) : (
              <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                No progress reports published yet.
              </p>
            )}
          </div>
          {latestReport && (
            <div>
              <button
                type="button"
                onClick={() => onOpenReport(latestReport.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F7F6F2] dark:bg-[#252A32] border border-[#E1E4E7] dark:border-[#2D333C] text-xs font-medium text-[#23272D] dark:text-[#ECEFF2] hover:border-[#30465A] transition-colors"
              >
                <span>Read report</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
