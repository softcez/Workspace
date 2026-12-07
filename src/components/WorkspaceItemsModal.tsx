import React, { useMemo, useState } from 'react';
import { Check, FolderKanban, Plus, Trash2, X } from 'lucide-react';
import {
  ClientProject,
  DeliverableStatus,
  PriorityLevel,
  ProjectDeliverable,
  ProjectStatus,
  ProjectTask,
  ProjectTaskStatus,
  ProjectUpdate,
  ProjectUpdateKind,
} from '../types';

interface WorkspaceItemsModalProps {
  open: boolean;
  clientId: string | null;
  clientName: string;
  projects: ClientProject[];
  tasks: ProjectTask[];
  deliverables: ProjectDeliverable[];
  updates: ProjectUpdate[];
  onClose: () => void;
  onCreateProject: (input: {
    clientId: string;
    name: string;
    description?: string;
    status?: ProjectStatus;
    deadline?: string;
  }) => Promise<string | null>;
  onDeleteProject: (projectId: string) => Promise<void>;
  onCreateTask: (input: {
    projectId: string;
    title: string;
    status?: ProjectTaskStatus;
    priority?: PriorityLevel;
    assignee?: string;
    dueDate?: string;
    assignedToClient?: boolean;
    visibleToClient?: boolean;
    showInPlanner?: boolean;
  }) => Promise<string | null>;
  onToggleTaskComplete: (task: ProjectTask) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onCreateDeliverable: (input: {
    projectId: string;
    title: string;
    description?: string;
    url?: string;
    fileLabel?: string;
    sendForReviewNow?: boolean;
  }) => Promise<string | null>;
  onAddDeliverableVersion: (
    deliverableId: string,
    input: { url: string; fileLabel: string; note: string; sendForReview?: boolean }
  ) => Promise<void>;
  onUpdateDeliverableMeta: (
    deliverableId: string,
    updates: { status?: DeliverableStatus; visibleToClient?: boolean }
  ) => Promise<void>;
  onDeleteDeliverable: (deliverableId: string) => Promise<void>;
  onCreateUpdate: (input: {
    projectId: string;
    kind: ProjectUpdateKind;
    title: string;
    body?: string;
    dueDate?: string;
    visibleToClient?: boolean;
  }) => Promise<void>;
  onUpdateUpdate: (updateId: string, updates: Partial<ProjectUpdate>) => Promise<void>;
  onDeleteUpdate: (updateId: string) => Promise<void>;
}

const INPUT_CLASS =
  'w-full rounded-xl border border-[#D4D8DD] dark:border-[#343B46] bg-[#FFFFFF] dark:bg-[#15181C] text-[#23272D] dark:text-[#ECEFF2] placeholder:text-[#5A626D]/75 px-3 py-2 text-xs focus:outline-none focus:border-[#30465A]';

export const WorkspaceItemsModal: React.FC<WorkspaceItemsModalProps> = ({
  open,
  clientId,
  clientName,
  projects,
  tasks,
  deliverables,
  updates,
  onClose,
  onCreateProject,
  onDeleteProject,
  onCreateTask,
  onToggleTaskComplete,
  onDeleteTask,
  onCreateDeliverable,
  onAddDeliverableVersion,
  onUpdateDeliverableMeta,
  onDeleteDeliverable,
  onCreateUpdate,
  onUpdateUpdate,
  onDeleteUpdate,
}) => {
  const [sectionTab, setSectionTab] = useState<'deliverables' | 'tasks' | 'milestones' | 'projects'>(
    'deliverables'
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const scopedProjects = useMemo(
    () => (clientId ? projects.filter((p) => p.clientId === clientId) : projects),
    [projects, clientId]
  );
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const activeProjectId =
    scopedProjects.find((p) => p.id === selectedProjectId)?.id || scopedProjects[0]?.id || '';

  const scopedTasks = useMemo(
    () => tasks.filter((t) => !clientId || t.clientId === clientId),
    [tasks, clientId]
  );
  const scopedDeliverables = useMemo(
    () => deliverables.filter((d) => !clientId || d.clientId === clientId),
    [deliverables, clientId]
  );
  const scopedUpdates = useMemo(
    () => updates.filter((u) => !clientId || u.clientId === clientId),
    [updates, clientId]
  );

  // Forms
  const [projName, setProjName] = useState('');
  const [projDeadline, setProjDeadline] = useState('');

  const [delTitle, setDelTitle] = useState('');
  const [delUrl, setDelUrl] = useState('');
  const [delLabel, setDelLabel] = useState('');
  const [delSendForReview, setDelSendForReview] = useState(true);
  const [newVerId, setNewVerId] = useState<string | null>(null);
  const [newVerUrl, setNewVerUrl] = useState('');
  const [newVerNote, setNewVerNote] = useState('');

  const [taskTitle, setTaskTitle] = useState('');
  const [taskDue, setTaskDue] = useState('');
  const [taskForClient, setTaskForClient] = useState(true);
  const [taskInPlanner, setTaskInPlanner] = useState(true);

  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [milestoneDue, setMilestoneDue] = useState('');
  const [milestoneKind, setMilestoneKind] = useState<ProjectUpdateKind>('milestone');

  if (!open || !clientId) return null;

  const ensureProject = async (): Promise<string> => {
    if (activeProjectId) return activeProjectId;
    const createdId = await onCreateProject({
      clientId,
      name: `${clientName} Main Workspace`,
      status: 'active',
    });
    if (!createdId) throw new Error('Could not create default project.');
    setSelectedProjectId(createdId);
    return createdId;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-label={`Manage items for ${clientName}`}
    >
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] p-6 shadow-[0_12px_36px_rgba(35,39,45,0.16)] space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-[#30465A] dark:text-[#9DB6CE]">
              Workspace Items
            </p>
            <h3 className="text-xl font-semibold text-[#23272D] dark:text-[#ECEFF2] flex items-center gap-2">
              <FolderKanban className="w-5 h-5 text-[#30465A] dark:text-[#9DB6CE]" />
              <span>{clientName}</span>
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close workspace items modal"
            className="p-1.5 rounded-xl text-[#5A626D] hover:text-[#23272D] dark:hover:text-[#ECEFF2] hover:bg-[#F7F6F2] dark:hover:bg-[#252A32]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E1E4E7] dark:border-[#2D333C] pb-3">
          <div className="flex flex-wrap gap-1.5">
            {(['deliverables', 'tasks', 'milestones', 'projects'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setSectionTab(tab);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
                  sectionTab === tab
                    ? 'bg-[#30465A] text-white dark:bg-[#496987]'
                    : 'bg-[#F7F6F2] dark:bg-[#252A32] text-[#5A626D] dark:text-[#A3ACB8] hover:text-[#23272D] dark:hover:text-[#ECEFF2]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {scopedProjects.length > 0 && sectionTab !== 'projects' && (
            <select
              aria-label="Target project"
              value={activeProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="rounded-lg border border-[#D4D8DD] dark:border-[#343B46] bg-[#F7F6F2] dark:bg-[#252A32] px-2.5 py-1.5 text-xs font-medium text-[#23272D] dark:text-[#ECEFF2]"
            >
              {scopedProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  Project: {p.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {errorMsg && (
          <p className="text-xs text-[#B91C1C] dark:text-[#F87171] bg-[#B91C1C]/10 border border-[#B91C1C]/25 rounded-xl px-3 py-2">
            {errorMsg}
          </p>
        )}

        {/* DELIVERABLES */}
        {sectionTab === 'deliverables' && (
          <div className="space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!delTitle.trim()) return;
                setErrorMsg(null);
                setBusy(true);
                try {
                  const pid = await ensureProject();
                  await onCreateDeliverable({
                    projectId: pid,
                    title: delTitle.trim(),
                    url: delUrl.trim(),
                    fileLabel: delLabel.trim(),
                    sendForReviewNow: delSendForReview,
                  });
                  setDelTitle('');
                  setDelUrl('');
                  setDelLabel('');
                } catch (err) {
                  setErrorMsg(err instanceof Error ? err.message : 'Unable to add deliverable.');
                } finally {
                  setBusy(false);
                }
              }}
              className="rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] p-3.5 space-y-2.5"
            >
              <p className="text-xs font-semibold text-[#23272D] dark:text-[#ECEFF2]">
                Add Deliverable for Review
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={delTitle}
                  onChange={(e) => setDelTitle(e.target.value)}
                  placeholder="Title (e.g. Q2 Brand Deck)"
                  className={INPUT_CLASS}
                />
                <input
                  type="url"
                  value={delUrl}
                  onChange={(e) => setDelUrl(e.target.value)}
                  placeholder="https://... (optional)"
                  className={INPUT_CLASS}
                />
                <input
                  type="text"
                  value={delLabel}
                  onChange={(e) => setDelLabel(e.target.value)}
                  placeholder="File label (e.g. Figma / Drive)"
                  className={INPUT_CLASS}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs text-[#23272D] dark:text-[#ECEFF2] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={delSendForReview}
                    onChange={(e) => setDelSendForReview(e.target.checked)}
                    className="accent-[#30465A]"
                  />
                  <span>Publish directly to client for review</span>
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#30465A] text-white text-xs font-medium hover:bg-[#253747] disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add deliverable</span>
                </button>
              </div>
            </form>

            {scopedDeliverables.length === 0 ? (
              <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">No deliverables yet.</p>
            ) : (
              <ul className="divide-y divide-[#E1E4E7] dark:divide-[#2D333C]">
                {scopedDeliverables.map((d) => (
                  <li key={d.id} className="py-2.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#23272D] dark:text-[#ECEFF2]">
                          {d.title} (v{d.currentVersion})
                        </p>
                        <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                          {d.projectName} · {d.status.replace(/_/g, ' ')}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setNewVerId(newVerId === d.id ? null : d.id);
                            setNewVerUrl(d.url);
                            setNewVerNote('');
                          }}
                          className="px-2.5 py-1 rounded-lg border border-[#E1E4E7] dark:border-[#2D333C] text-xs font-medium text-[#23272D] dark:text-[#ECEFF2]"
                        >
                          + Version
                        </button>
                        {d.status === 'draft' && (
                          <button
                            type="button"
                            onClick={() =>
                              void onUpdateDeliverableMeta(d.id, {
                                status: 'ready_for_review',
                                visibleToClient: true,
                              })
                            }
                            className="px-2.5 py-1 rounded-lg bg-[#30465A] text-white text-xs font-medium"
                          >
                            Send to client
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void onDeleteDeliverable(d.id)}
                          aria-label={`Delete ${d.title}`}
                          className="p-1.5 rounded-lg text-[#5A626D] hover:text-[#B91C1C]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {newVerId === d.id && (
                      <div className="flex flex-wrap gap-2 bg-[#F7F6F2] dark:bg-[#252A32] p-2.5 rounded-xl">
                        <input
                          type="url"
                          value={newVerUrl}
                          onChange={(e) => setNewVerUrl(e.target.value)}
                          placeholder="Updated link (https://...)"
                          className={`flex-1 min-w-[160px] ${INPUT_CLASS}`}
                        />
                        <input
                          type="text"
                          value={newVerNote}
                          onChange={(e) => setNewVerNote(e.target.value)}
                          placeholder="Version note"
                          className={`flex-1 min-w-[140px] ${INPUT_CLASS}`}
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            await onAddDeliverableVersion(d.id, {
                              url: newVerUrl,
                              fileLabel: d.fileLabel,
                              note: newVerNote,
                              sendForReview: true,
                            });
                            setNewVerId(null);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#30465A] text-white text-xs font-medium"
                        >
                          Save v{d.currentVersion + 1}
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* TASKS */}
        {sectionTab === 'tasks' && (
          <div className="space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!taskTitle.trim()) return;
                setErrorMsg(null);
                setBusy(true);
                try {
                  const pid = await ensureProject();
                  await onCreateTask({
                    projectId: pid,
                    title: taskTitle.trim(),
                    dueDate: taskDue,
                    priority: 'medium',
                    assignedToClient: taskForClient,
                    visibleToClient: taskForClient,
                    showInPlanner: taskInPlanner,
                  });
                  setTaskTitle('');
                  setTaskDue('');
                } catch (err) {
                  setErrorMsg(err instanceof Error ? err.message : 'Unable to add task.');
                } finally {
                  setBusy(false);
                }
              }}
              className="rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] p-3.5 space-y-2.5"
            >
              <p className="text-xs font-semibold text-[#23272D] dark:text-[#ECEFF2]">Add Project Task</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Task title (e.g. Upload brand photos)"
                  className={`sm:col-span-2 ${INPUT_CLASS}`}
                />
                <input
                  type="date"
                  value={taskDue}
                  onChange={(e) => setTaskDue(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-3 text-xs text-[#23272D] dark:text-[#ECEFF2]">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={taskForClient}
                      onChange={(e) => setTaskForClient(e.target.checked)}
                      className="accent-[#30465A]"
                    />
                    <span>Assign to client (Needs Your Attention)</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={taskInPlanner}
                      onChange={(e) => setTaskInPlanner(e.target.checked)}
                      className="accent-[#30465A]"
                    />
                    <span>Show in my daily planner</span>
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#30465A] text-white text-xs font-medium hover:bg-[#253747] disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add task</span>
                </button>
              </div>
            </form>

            {scopedTasks.length === 0 ? (
              <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">No project tasks yet.</p>
            ) : (
              <ul className="divide-y divide-[#E1E4E7] dark:divide-[#2D333C]">
                {scopedTasks.map((t) => (
                  <li key={t.id} className="py-2 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => void onToggleTaskComplete(t)}
                      className="flex items-center gap-2.5 text-left min-w-0"
                    >
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                          t.completed
                            ? 'bg-[#30465A] border-[#30465A] text-white'
                            : 'border-[#30465A]/50'
                        }`}
                      >
                        {t.completed && <Check className="w-3 h-3" />}
                      </span>
                      <div className="min-w-0">
                        <p
                          className={`text-sm truncate ${
                            t.completed
                              ? 'line-through text-[#5A626D]'
                              : 'text-[#23272D] dark:text-[#ECEFF2]'
                          }`}
                        >
                          {t.title}
                        </p>
                        <p className="text-[11px] text-[#5A626D] dark:text-[#A3ACB8]">
                          {t.projectName}
                          {t.assignedToClient ? ' · Client action' : ''}
                          {t.dueDate ? ` · Due ${t.dueDate}` : ''}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteTask(t.id)}
                      className="p-1.5 rounded-lg text-[#5A626D] hover:text-[#B91C1C]"
                      aria-label={`Delete ${t.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* MILESTONES / UPDATES */}
        {sectionTab === 'milestones' && (
          <div className="space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!milestoneTitle.trim()) return;
                setErrorMsg(null);
                setBusy(true);
                try {
                  const pid = await ensureProject();
                  await onCreateUpdate({
                    projectId: pid,
                    kind: milestoneKind,
                    title: milestoneTitle.trim(),
                    dueDate: milestoneDue,
                    visibleToClient: milestoneKind !== 'internal_note',
                  });
                  setMilestoneTitle('');
                  setMilestoneDue('');
                } catch (err) {
                  setErrorMsg(err instanceof Error ? err.message : 'Unable to save milestone.');
                } finally {
                  setBusy(false);
                }
              }}
              className="rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] p-3.5 space-y-2.5"
            >
              <p className="text-xs font-semibold text-[#23272D] dark:text-[#ECEFF2]">
                Add Milestone or Update
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <select
                  value={milestoneKind}
                  onChange={(e) => setMilestoneKind(e.target.value as ProjectUpdateKind)}
                  className={INPUT_CLASS}
                >
                  <option value="milestone">Client Milestone</option>
                  <option value="update">Shared Update</option>
                  <option value="internal_note">Internal Note</option>
                </select>
                <input
                  type="text"
                  required
                  value={milestoneTitle}
                  onChange={(e) => setMilestoneTitle(e.target.value)}
                  placeholder="Title (e.g. Launch Review)"
                  className={`sm:col-span-2 ${INPUT_CLASS}`}
                />
                <input
                  type="date"
                  value={milestoneDue}
                  onChange={(e) => setMilestoneDue(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#30465A] text-white text-xs font-medium hover:bg-[#253747] disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add item</span>
                </button>
              </div>
            </form>

            {scopedUpdates.length === 0 ? (
              <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">No milestones or updates yet.</p>
            ) : (
              <ul className="divide-y divide-[#E1E4E7] dark:divide-[#2D333C]">
                {scopedUpdates.map((u) => (
                  <li key={u.id} className="py-2 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => void onUpdateUpdate(u.id, { completed: !u.completed })}
                      className="flex items-center gap-2.5 text-left min-w-0"
                    >
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                          u.completed
                            ? 'bg-[#3B7A57] border-[#3B7A57] text-white'
                            : 'border-[#30465A]/50'
                        }`}
                      >
                        {u.completed && <Check className="w-3 h-3" />}
                      </span>
                      <div className="min-w-0">
                        <p
                          className={`text-sm truncate ${
                            u.completed
                              ? 'line-through text-[#5A626D]'
                              : 'text-[#23272D] dark:text-[#ECEFF2]'
                          }`}
                        >
                          {u.title}
                        </p>
                        <p className="text-[11px] text-[#5A626D] dark:text-[#A3ACB8]">
                          {u.kind.replace(/_/g, ' ')} · {u.projectName}
                          {u.dueDate ? ` · Due ${u.dueDate}` : ''}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteUpdate(u.id)}
                      className="p-1.5 rounded-lg text-[#5A626D] hover:text-[#B91C1C]"
                      aria-label={`Delete ${u.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* PROJECTS */}
        {sectionTab === 'projects' && (
          <div className="space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!projName.trim()) return;
                setErrorMsg(null);
                setBusy(true);
                try {
                  await onCreateProject({
                    clientId,
                    name: projName.trim(),
                    status: 'active',
                    deadline: projDeadline,
                  });
                  setProjName('');
                  setProjDeadline('');
                } catch (err) {
                  setErrorMsg(err instanceof Error ? err.message : 'Unable to add project.');
                } finally {
                  setBusy(false);
                }
              }}
              className="rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] p-3.5 space-y-2.5"
            >
              <p className="text-xs font-semibold text-[#23272D] dark:text-[#ECEFF2]">
                Create Project Container
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={projName}
                  onChange={(e) => setProjName(e.target.value)}
                  placeholder="Project name (e.g. Brand Retainer)"
                  className={`sm:col-span-2 ${INPUT_CLASS}`}
                />
                <input
                  type="date"
                  value={projDeadline}
                  onChange={(e) => setProjDeadline(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#30465A] text-white text-xs font-medium hover:bg-[#253747] disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add project</span>
                </button>
              </div>
            </form>

            {scopedProjects.length === 0 ? (
              <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">No projects yet.</p>
            ) : (
              <ul className="divide-y divide-[#E1E4E7] dark:divide-[#2D333C]">
                {scopedProjects.map((p) => (
                  <li key={p.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-[#23272D] dark:text-[#ECEFF2]">{p.name}</p>
                      <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                        {p.status}
                        {p.deadline ? ` · Deadline ${p.deadline}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onDeleteProject(p.id)}
                      className="p-1.5 rounded-lg text-[#5A626D] hover:text-[#B91C1C]"
                      aria-label={`Delete ${p.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
