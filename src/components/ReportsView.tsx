import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Download,
  FileText,
  Printer,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { apiJson } from '../api/client';
import {
  ClientProject,
  ProjectDeliverable,
  ProjectMeeting,
  ProjectReport,
  ProjectTask,
  ProjectUpdate,
} from '../types';
import { buildCsvContent, downloadTextFile } from '../utils/url';
import { shiftDateKey } from '../utils/time';

interface ReportsViewProps {
  isManagerView: boolean;
  projects: ClientProject[];
  tasks: ProjectTask[];
  deliverables: ProjectDeliverable[];
  updates: ProjectUpdate[];
  meetings: ProjectMeeting[];
  reports: ProjectReport[];
  todayKey: string;
  focusedReportId?: string | null;
  onSaveReport: (input: {
    reportId?: string;
    projectId: string;
    title: string;
    dateFrom: string;
    dateTo: string;
    completedWork: string[];
    currentTasksAndBlockers: string[];
    deliverableSummary: string[];
    upcomingMilestones: string[];
    nextSteps: string;
    aiSummary: string;
    publish?: boolean;
  }) => Promise<string | null>;
  onTogglePublish: (report: ProjectReport, publish: boolean) => Promise<void>;
  onDeleteReport: (reportId: string) => Promise<void>;
}

const CARD_CLASS =
  'rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] p-5 shadow-[0_1px_3px_rgba(35,39,45,0.04)] dark:shadow-none';
const INPUT_CLASS =
  'w-full rounded-lg border border-[#D4D8DD] dark:border-[#373E49] bg-[#FFFFFF] dark:bg-[#15181C] text-[#23272D] dark:text-[#ECEFF2] placeholder:text-[#5A626D]/70 px-3 py-2 text-sm focus:outline-none focus:border-[#30465A] focus:ring-2 focus:ring-[#30465A]/20';
const PRIMARY_BTN_CLASS =
  'bg-[#30465A] text-[#FFFFFF] border border-[#30465A] hover:bg-[#253747] dark:bg-[#496987] dark:border-[#496987] dark:hover:bg-[#3B5771] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]';
const SECONDARY_BTN_CLASS =
  'border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] text-[#23272D] dark:text-[#ECEFF2] hover:border-[#30465A] dark:hover:border-[#496987] transition-colors';

export const ReportsView: React.FC<ReportsViewProps> = ({
  isManagerView,
  projects,
  tasks,
  deliverables,
  updates,
  meetings,
  reports,
  todayKey,
  focusedReportId = null,
  onSaveReport,
  onTogglePublish,
  onDeleteReport,
}) => {
  const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?.id || '');
  const [dateFrom, setDateFrom] = useState(() => shiftDateKey(todayKey, -7));
  const [dateTo, setDateTo] = useState(todayKey);
  const [title, setTitle] = useState('');
  const [aiSummary, setAiSummary] = useState('');
  const [nextSteps, setNextSteps] = useState('');
  const [editingReportId, setEditingReportId] = useState<string | null>(null);
  const [isDraftingAi, setIsDraftingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!projects.some((p) => p.id === selectedProjectId)) {
      setSelectedProjectId(projects[0]?.id || '');
    }
  }, [projects, selectedProjectId]);

  const publishedReports = useMemo(
    () =>
      reports
        .filter((r) => r.status === 'published' && r.visibleToClient)
        .sort((a, b) => (b.publishedAt || b.dateTo).localeCompare(a.publishedAt || a.dateTo)),
    [reports]
  );

  const [selectedClientReportId, setSelectedClientReportId] = useState<string>(
    focusedReportId || publishedReports[0]?.id || ''
  );

  useEffect(() => {
    if (focusedReportId) {
      setSelectedClientReportId(focusedReportId);
      const target = reports.find((r) => r.id === focusedReportId);
      if (target && isManagerView) {
        setSelectedProjectId(target.projectId);
        setEditingReportId(target.id);
        setTitle(target.title);
        setDateFrom(target.dateFrom);
        setDateTo(target.dateTo);
        setAiSummary(target.aiSummary);
        setNextSteps(target.nextSteps);
      }
    }
  }, [focusedReportId, reports, isManagerView]);

  const activeClientReport = useMemo(
    () =>
      publishedReports.find((r) => r.id === selectedClientReportId) ||
      publishedReports[0] ||
      null,
    [publishedReports, selectedClientReportId]
  );

  const project = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || projects[0] || null,
    [projects, selectedProjectId]
  );

  const compiled = useMemo(() => {
    if (!project) {
      return {
        completedWork: [] as string[],
        currentTasksAndBlockers: [] as string[],
        deliverableSummary: [] as string[],
        upcomingMilestones: [] as string[],
      };
    }

    const projTasks = tasks.filter((t) => t.projectId === project.id);
    const completedWork = projTasks
      .filter(
        (t) =>
          t.completed &&
          (!t.completedDate || (t.completedDate >= dateFrom && t.completedDate <= dateTo))
      )
      .map(
        (t) =>
          `${t.title}${t.assignee ? ` (${t.assignee})` : ''}${t.completedDate ? ` — completed ${t.completedDate}` : ''}`
      );

    const currentTasksAndBlockers = projTasks
      .filter((t) => !t.completed)
      .map(
        (t) =>
          `[${t.status.replace('_', ' ')}] ${t.title}${t.dueDate ? ` · due ${t.dueDate}` : ''}`
      );

    const deliverableSummary = deliverables
      .filter((d) => d.projectId === project.id)
      .map((d) => `${d.title} (v${d.currentVersion}) — ${d.status.replace(/_/g, ' ')}`);

    const upcomingMilestones = [
      ...updates
        .filter((u) => u.projectId === project.id && u.kind === 'milestone' && !u.completed)
        .map((u) => `Milestone: ${u.title}${u.dueDate ? ` (${u.dueDate})` : ''}`),
      ...meetings
        .filter((m) => m.projectId === project.id && m.dateKey >= dateFrom)
        .map(
          (m) => `Meeting: ${m.title} on ${m.dateKey}${m.timeLabel ? ` at ${m.timeLabel}` : ''}`
        ),
    ];

    return {
      completedWork,
      currentTasksAndBlockers,
      deliverableSummary,
      upcomingMilestones,
    };
  }, [project, tasks, deliverables, updates, meetings, dateFrom, dateTo]);

  const handleDraftWithAi = async () => {
    if (!project) return;
    setAiError(null);
    setIsDraftingAi(true);
    try {
      const json = await apiJson<{ summary?: string; error?: string }>('/api/reports/draft', {
        method: 'POST',
        body: JSON.stringify({
          projectName: project.name,
          clientName: project.clientName,
          dateFrom,
          dateTo,
          ...compiled,
          nextSteps,
        }),
      });
      if (!json.summary) {
        throw new Error(json.error || 'AI drafting unavailable — edit the summary manually below.');
      }
      setAiSummary(json.summary);
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'AI drafting unavailable — you can edit and publish manually.'
      );
    } finally {
      setIsDraftingAi(false);
    }
  };

  const handleSave = async (publish: boolean) => {
    if (!project) return;
    const resolvedTitle =
      title.trim() || `${project.name} Progress Report (${dateFrom} to ${dateTo})`;
    const id = await onSaveReport({
      reportId: editingReportId || undefined,
      projectId: project.id,
      title: resolvedTitle,
      dateFrom,
      dateTo,
      ...compiled,
      nextSteps,
      aiSummary,
      publish,
    });
    if (id) {
      setEditingReportId(id);
      setSaveMessage(
        publish ? `Published to ${project.clientName || 'client'} workspace.` : 'Draft saved privately.'
      );
      setTimeout(() => setSaveMessage(null), 3000);
    }
  };

  const loadExistingReport = (r: ProjectReport) => {
    setSelectedProjectId(r.projectId);
    setEditingReportId(r.id);
    setTitle(r.title);
    setDateFrom(r.dateFrom);
    setDateTo(r.dateTo);
    setAiSummary(r.aiSummary);
    setNextSteps(r.nextSteps);
  };

  const handleExportCsv = (targetReport?: ProjectReport) => {
    const pName = targetReport ? targetReport.projectName : project?.name || 'Project';
    const dFrom = targetReport ? targetReport.dateFrom : dateFrom;
    const dTo = targetReport ? targetReport.dateTo : dateTo;
    const repTitle =
      targetReport?.title || title.trim() || `${pName} Progress Report (${dFrom} to ${dTo})`;
    const cw = targetReport ? targetReport.completedWork : compiled.completedWork;
    const ct = targetReport
      ? targetReport.currentTasksAndBlockers
      : compiled.currentTasksAndBlockers;
    const ds = targetReport ? targetReport.deliverableSummary : compiled.deliverableSummary;
    const um = targetReport ? targetReport.upcomingMilestones : compiled.upcomingMilestones;
    const summaryText = targetReport ? targetReport.aiSummary : aiSummary;
    const nextText = targetReport ? targetReport.nextSteps : nextSteps;

    const rows: Array<Array<string | number>> = [
      ['Report Title', repTitle],
      ['Project', pName],
      ['Date Range', `${dFrom} to ${dTo}`],
      ['Executive Summary', summaryText || '—'],
      ...cw.map((item) => ['Completed Work', item]),
      ...ct.map((item) => ['Active Tasks & Blockers', item]),
      ...ds.map((item) => ['Deliverables & Approvals', item]),
      ...um.map((item) => ['Upcoming Milestones & Meetings', item]),
      ['Next Steps', nextText || '—'],
    ];
    const safeSlug = pName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
    downloadTextFile(
      `${safeSlug || 'project'}-report-${dFrom}-to-${dTo}.csv`,
      buildCsvContent(['Section', 'Details'], rows),
      'text/csv;charset=utf-8;'
    );
  };

  // CLIENT / PREVIEW VIEW: Published Reports Reader Only
  if (!isManagerView) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 no-print">
          <div>
            <h2 className="text-2xl font-semibold text-[#23272D] dark:text-[#ECEFF2]">Reports</h2>
            <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8]">
              Published progress reports, executive summaries, completed work, and next steps.
            </p>
          </div>
          {activeClientReport && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleExportCsv(activeClientReport)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium ${SECONDARY_BTN_CLASS}`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium ${SECONDARY_BTN_CLASS}`}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / PDF</span>
              </button>
            </div>
          )}
        </div>

        {publishedReports.length === 0 ? (
          <div className={`${CARD_CLASS} py-12 text-center space-y-2`}>
            <FileText className="w-6 h-6 text-[#30465A] dark:text-[#7DA1C4] mx-auto" />
            <p className="text-lg font-semibold text-[#23272D] dark:text-[#ECEFF2]">
              No published reports yet
            </p>
            <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8]">
              Progress reports will appear here once published to your workspace.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-4 space-y-2 no-print">
              {publishedReports.map((r) => {
                const isSelected = activeClientReport?.id === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedClientReportId(r.id)}
                    className={`w-full text-left rounded-xl border p-4 transition-colors ${
                      isSelected
                        ? 'border-[#30465A] bg-[#FFFFFF] dark:border-[#496987] dark:bg-[#252A32]'
                        : 'border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] hover:border-[#30465A]/60'
                    }`}
                  >
                    <p className="text-base font-semibold text-[#23272D] dark:text-[#ECEFF2]">
                      {r.title}
                    </p>
                    <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8] mt-0.5">
                      {r.projectName} · {r.dateFrom} to {r.dateTo}
                    </p>
                  </button>
                );
              })}
            </div>

            {activeClientReport && (
              <div className={`lg:col-span-8 ${CARD_CLASS} space-y-5 print-reset`}>
                <div className="border-b border-[#E1E4E7] dark:border-[#2D333C] pb-4">
                  <p className="text-xs uppercase tracking-wider font-medium text-[#30465A] dark:text-[#7DA1C4]">
                    {activeClientReport.projectName} · {activeClientReport.dateFrom} to{' '}
                    {activeClientReport.dateTo}
                  </p>
                  <h3 className="text-2xl font-semibold text-[#23272D] dark:text-[#ECEFF2] mt-1">
                    {activeClientReport.title}
                  </h3>
                </div>

                {activeClientReport.aiSummary && (
                  <div className="space-y-1">
                    <h4 className="text-xs uppercase tracking-wider font-semibold text-[#5A626D] dark:text-[#A3ACB8]">
                      Executive Summary
                    </h4>
                    <p className="text-sm text-[#23272D] dark:text-[#ECEFF2] whitespace-pre-wrap leading-relaxed">
                      {activeClientReport.aiSummary}
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div className="space-y-1.5">
                    <h4 className="text-xs uppercase tracking-wider font-semibold text-[#5A626D] dark:text-[#A3ACB8]">
                      Completed Work ({activeClientReport.completedWork.length})
                    </h4>
                    {activeClientReport.completedWork.length === 0 ? (
                      <p className="text-xs text-[#5A626D]">None recorded in this period.</p>
                    ) : (
                      <ul className="list-disc pl-4 space-y-1 text-xs text-[#23272D] dark:text-[#ECEFF2]">
                        {activeClientReport.completedWork.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <h4 className="text-xs uppercase tracking-wider font-semibold text-[#5A626D] dark:text-[#A3ACB8]">
                      Open Tasks &amp; Blockers ({activeClientReport.currentTasksAndBlockers.length})
                    </h4>
                    {activeClientReport.currentTasksAndBlockers.length === 0 ? (
                      <p className="text-xs text-[#5A626D]">No open tasks.</p>
                    ) : (
                      <ul className="list-disc pl-4 space-y-1 text-xs text-[#23272D] dark:text-[#ECEFF2]">
                        {activeClientReport.currentTasksAndBlockers.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <h4 className="text-xs uppercase tracking-wider font-semibold text-[#5A626D] dark:text-[#A3ACB8]">
                      Deliverables &amp; Approvals ({activeClientReport.deliverableSummary.length})
                    </h4>
                    {activeClientReport.deliverableSummary.length === 0 ? (
                      <p className="text-xs text-[#5A626D]">No deliverables logged.</p>
                    ) : (
                      <ul className="list-disc pl-4 space-y-1 text-xs text-[#23272D] dark:text-[#ECEFF2]">
                        {activeClientReport.deliverableSummary.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <h4 className="text-xs uppercase tracking-wider font-semibold text-[#5A626D] dark:text-[#A3ACB8]">
                      Upcoming Milestones &amp; Meetings ({activeClientReport.upcomingMilestones.length})
                    </h4>
                    {activeClientReport.upcomingMilestones.length === 0 ? (
                      <p className="text-xs text-[#5A626D]">None scheduled.</p>
                    ) : (
                      <ul className="list-disc pl-4 space-y-1 text-xs text-[#23272D] dark:text-[#ECEFF2]">
                        {activeClientReport.upcomingMilestones.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {activeClientReport.nextSteps && (
                  <div className="pt-3 border-t border-[#E1E4E7] dark:border-[#2D333C] space-y-1">
                    <h4 className="text-xs uppercase tracking-wider font-semibold text-[#5A626D] dark:text-[#A3ACB8]">
                      Next Steps
                    </h4>
                    <p className="text-sm text-[#23272D] dark:text-[#ECEFF2] whitespace-pre-wrap">
                      {activeClientReport.nextSteps}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // MANAGER VIEW: Full Builder + Drafts + Publish Controls
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h2 className="text-2xl font-semibold text-[#23272D] dark:text-[#ECEFF2]">Reports</h2>
          <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8]">
            Build progress reports from recorded activity, save drafts, publish to the client workspace, and export CSV or PDF.
          </p>
        </div>
        {editingReportId && (
          <button
            type="button"
            onClick={() => {
              setEditingReportId(null);
              setTitle('');
              setAiSummary('');
              setNextSteps('');
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium ${SECONDARY_BTN_CLASS}`}
          >
            Start fresh draft
          </button>
        )}
      </div>

      {projects.length === 0 ? (
        <div className={`${CARD_CLASS} py-12 text-center space-y-2`}>
          <FileText className="w-6 h-6 text-[#30465A] dark:text-[#7DA1C4] mx-auto" />
          <p className="text-lg font-semibold text-[#23272D] dark:text-[#ECEFF2]">
            No projects to report on yet
          </p>
          <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8]">
            Create a workspace project item from Client Overview or Manage Clients first so reports can compile activity.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8 space-y-5">
            <div className={`${CARD_CLASS} space-y-4 no-print`}>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                    Project
                  </span>
                  <select
                    value={project?.id || ''}
                    onChange={(e) => {
                      setSelectedProjectId(e.target.value);
                      setEditingReportId(null);
                    }}
                    className={INPUT_CLASS}
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.clientName})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                    From
                  </span>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                    To
                  </span>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                  Report title
                </span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={`${project?.name || 'Project'} Progress Report (${dateFrom} to ${dateTo})`}
                  className={INPUT_CLASS}
                />
              </label>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                    Executive summary (grounded in recorded project data)
                  </span>
                  <button
                    type="button"
                    disabled={isDraftingAi}
                    onClick={() => void handleDraftWithAi()}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium disabled:opacity-50 ${SECONDARY_BTN_CLASS}`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#30465A] dark:text-[#7DA1C4]" />
                    <span>{isDraftingAi ? 'Drafting...' : 'Draft summary with AI'}</span>
                  </button>
                </div>
                {aiError && (
                  <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">{aiError}</p>
                )}
                <textarea
                  rows={4}
                  value={aiSummary}
                  onChange={(e) => setAiSummary(e.target.value)}
                  placeholder="Click 'Draft summary with AI' or write your summary manually..."
                  className={INPUT_CLASS}
                />
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                  Next steps for client / team
                </span>
                <textarea
                  rows={2}
                  value={nextSteps}
                  onChange={(e) => setNextSteps(e.target.value)}
                  placeholder="Recommended next actions..."
                  className={INPUT_CLASS}
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E1E4E7] dark:border-[#2D333C]">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSave(false)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-medium ${SECONDARY_BTN_CLASS}`}
                  >
                    Save private draft
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSave(true)}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium ${PRIMARY_BTN_CLASS}`}
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Publish to {project?.clientName || 'client'}</span>
                  </button>
                  {saveMessage && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#3B7A57] dark:text-[#66B588]">
                      <Check className="w-3.5 h-3.5" />
                      {saveMessage}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleExportCsv()}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium ${SECONDARY_BTN_CLASS}`}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium ${SECONDARY_BTN_CLASS}`}
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print / PDF</span>
                  </button>
                </div>
              </div>
            </div>

            {project && (
              <div className={`${CARD_CLASS} space-y-5 print-reset`}>
                <div className="border-b border-[#E1E4E7] dark:border-[#2D333C] pb-4">
                  <p className="text-xs uppercase tracking-wider font-medium text-[#30465A] dark:text-[#7DA1C4]">
                    {project.clientName} · {dateFrom} to {dateTo}
                  </p>
                  <h3 className="text-2xl font-semibold text-[#23272D] dark:text-[#ECEFF2] mt-1">
                    {title.trim() || `${project.name} Progress Report`}
                  </h3>
                </div>

                {aiSummary && (
                  <div className="space-y-1">
                    <h4 className="text-xs uppercase tracking-wider font-semibold text-[#5A626D] dark:text-[#A3ACB8]">
                      Executive Summary
                    </h4>
                    <p className="text-sm text-[#23272D] dark:text-[#ECEFF2] whitespace-pre-wrap leading-relaxed">
                      {aiSummary}
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div className="space-y-1.5">
                    <h4 className="text-xs uppercase tracking-wider font-semibold text-[#5A626D] dark:text-[#A3ACB8]">
                      Completed Work ({compiled.completedWork.length})
                    </h4>
                    {compiled.completedWork.length === 0 ? (
                      <p className="text-xs text-[#5A626D]">None recorded in this range.</p>
                    ) : (
                      <ul className="list-disc pl-4 space-y-1 text-xs text-[#23272D] dark:text-[#ECEFF2]">
                        {compiled.completedWork.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <h4 className="text-xs uppercase tracking-wider font-semibold text-[#5A626D] dark:text-[#A3ACB8]">
                      Current Tasks &amp; Blockers ({compiled.currentTasksAndBlockers.length})
                    </h4>
                    {compiled.currentTasksAndBlockers.length === 0 ? (
                      <p className="text-xs text-[#5A626D]">No open tasks.</p>
                    ) : (
                      <ul className="list-disc pl-4 space-y-1 text-xs text-[#23272D] dark:text-[#ECEFF2]">
                        {compiled.currentTasksAndBlockers.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <h4 className="text-xs uppercase tracking-wider font-semibold text-[#5A626D] dark:text-[#A3ACB8]">
                      Deliverables &amp; Approvals ({compiled.deliverableSummary.length})
                    </h4>
                    {compiled.deliverableSummary.length === 0 ? (
                      <p className="text-xs text-[#5A626D]">No deliverables logged.</p>
                    ) : (
                      <ul className="list-disc pl-4 space-y-1 text-xs text-[#23272D] dark:text-[#ECEFF2]">
                        {compiled.deliverableSummary.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <h4 className="text-xs uppercase tracking-wider font-semibold text-[#5A626D] dark:text-[#A3ACB8]">
                      Upcoming Milestones &amp; Meetings ({compiled.upcomingMilestones.length})
                    </h4>
                    {compiled.upcomingMilestones.length === 0 ? (
                      <p className="text-xs text-[#5A626D]">None scheduled.</p>
                    ) : (
                      <ul className="list-disc pl-4 space-y-1 text-xs text-[#23272D] dark:text-[#ECEFF2]">
                        {compiled.upcomingMilestones.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {nextSteps && (
                  <div className="pt-3 border-t border-[#E1E4E7] dark:border-[#2D333C] space-y-1">
                    <h4 className="text-xs uppercase tracking-wider font-semibold text-[#5A626D] dark:text-[#A3ACB8]">
                      Next Steps
                    </h4>
                    <p className="text-sm text-[#23272D] dark:text-[#ECEFF2] whitespace-pre-wrap">
                      {nextSteps}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="lg:col-span-4 space-y-3 no-print">
            <div className={CARD_CLASS}>
              <h3 className="text-base font-semibold text-[#23272D] dark:text-[#ECEFF2] mb-3">
                Saved reports ({reports.length})
              </h3>
              {reports.length === 0 ? (
                <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                  Reports stay private drafts until published to the client workspace.
                </p>
              ) : (
                <ul className="divide-y divide-[#E1E4E7] dark:divide-[#2D333C]">
                  {reports.map((r) => (
                    <li key={r.id} className="py-3 first:pt-0 last:pb-0 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => loadExistingReport(r)}
                          className="text-left min-w-0"
                        >
                          <p className="text-sm font-medium text-[#23272D] dark:text-[#ECEFF2] hover:text-[#30465A] truncate">
                            {r.title}
                          </p>
                          <p className="text-[11px] text-[#5A626D] dark:text-[#A3ACB8]">
                            {r.projectName} · {r.dateFrom} → {r.dateTo}
                          </p>
                        </button>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-medium shrink-0 ${
                            r.status === 'published'
                              ? 'bg-[#3B7A57]/12 text-[#3B7A57] dark:text-[#66B588]'
                              : 'bg-[#F7F6F2] text-[#5A626D] dark:bg-[#252A32] dark:text-[#A3ACB8]'
                          }`}
                        >
                          {r.status === 'published' ? 'Published' : 'Draft'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => void onTogglePublish(r, r.status !== 'published')}
                          className="text-[#30465A] dark:text-[#7DA1C4] font-medium hover:underline"
                        >
                          {r.status === 'published' ? 'Move to draft' : 'Publish'}
                        </button>
                        <span>·</span>
                        <button
                          type="button"
                          onClick={() => handleExportCsv(r)}
                          className="text-[#5A626D] hover:text-[#23272D] dark:hover:text-[#ECEFF2]"
                        >
                          CSV
                        </button>
                        <span>·</span>
                        <button
                          type="button"
                          onClick={() => void onDeleteReport(r.id)}
                          className="text-[#5A626D] hover:text-[#B91C1C]"
                          aria-label={`Delete ${r.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
