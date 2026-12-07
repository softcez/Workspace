import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  ListChecks,
  Plus,
  Trash2,
} from 'lucide-react';
import { ClientProject, ProjectMeeting } from '../types';
import { sanitizeExternalUrl } from '../utils/url';

interface MeetingsViewProps {
  isManagerView: boolean;
  projects: ClientProject[];
  meetings: ProjectMeeting[];
  todayKey: string;
  onCreateMeeting: (input: {
    projectId: string;
    title: string;
    dateKey: string;
    timeLabel?: string;
    meetingLink?: string;
    summaryNotes?: string;
    agenda?: string;
    recap?: string;
    decisions?: string[];
    actionItems?: string[];
    visibleToClient?: boolean;
  }) => Promise<string | null>;
  onUpdateMeeting: (
    meetingId: string,
    updates: Partial<
      Pick<
        ProjectMeeting,
        | 'title'
        | 'dateKey'
        | 'timeLabel'
        | 'meetingLink'
        | 'summaryNotes'
        | 'agenda'
        | 'recap'
        | 'decisions'
        | 'actionItems'
        | 'visibleToClient'
      >
    >
  ) => Promise<void>;
  onDeleteMeeting: (meetingId: string) => Promise<void>;
}

const CARD_CLASS =
  'rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] p-5 shadow-[0_1px_3px_rgba(35,39,45,0.04)] dark:shadow-none';
const INPUT_CLASS =
  'w-full rounded-lg border border-[#D4D8DD] dark:border-[#373E49] bg-[#FFFFFF] dark:bg-[#15181C] text-[#23272D] dark:text-[#ECEFF2] placeholder:text-[#5A626D]/70 px-3 py-2 text-sm focus:outline-none focus:border-[#30465A] focus:ring-2 focus:ring-[#30465A]/20';
const PRIMARY_BTN_CLASS =
  'bg-[#30465A] text-[#FFFFFF] border border-[#30465A] hover:bg-[#253747] dark:bg-[#496987] dark:border-[#496987] dark:hover:bg-[#3B5771] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]';

function parseLines(raw: string): string[] {
  return raw
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
}

export const MeetingsView: React.FC<MeetingsViewProps> = ({
  isManagerView,
  projects,
  meetings,
  todayKey,
  onCreateMeeting,
  onUpdateMeeting,
  onDeleteMeeting,
}) => {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    projectId: projects[0]?.id || '',
    title: '',
    dateKey: todayKey,
    timeLabel: '10:00 AM',
    meetingLink: '',
    agenda: '',
    recap: '',
    decisionsText: '',
    actionItemsText: '',
    visibleToClient: true,
  });

  useEffect(() => {
    if (!projects.some((p) => p.id === form.projectId)) {
      setForm((prev) => ({ ...prev, projectId: projects[0]?.id || '' }));
    }
  }, [projects, form.projectId]);

  const resetForm = () => {
    setEditingId(null);
    setErrorMsg(null);
    setShowForm(false);
    setForm({
      projectId: projects[0]?.id || '',
      title: '',
      dateKey: todayKey,
      timeLabel: '10:00 AM',
      meetingLink: '',
      agenda: '',
      recap: '',
      decisionsText: '',
      actionItemsText: '',
      visibleToClient: true,
    });
  };

  const startEdit = (m: ProjectMeeting) => {
    setEditingId(m.id);
    setErrorMsg(null);
    setForm({
      projectId: m.projectId,
      title: m.title,
      dateKey: m.dateKey,
      timeLabel: m.timeLabel,
      meetingLink: m.meetingLink,
      agenda: m.agenda || m.summaryNotes || '',
      recap: m.recap || '',
      decisionsText: (m.decisions ?? []).join('\n'),
      actionItemsText: (m.actionItems ?? []).join('\n'),
      visibleToClient: m.visibleToClient,
    });
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setErrorMsg('Meeting title is required.');
      return;
    }
    const targetProjectId = form.projectId || projects[0]?.id || '';
    if (!editingId && !targetProjectId) {
      setErrorMsg('Add a project item in Client Overview or Manage Clients first.');
      return;
    }
    setErrorMsg(null);
    setSaving(true);
    try {
      const decisions = parseLines(form.decisionsText);
      const actionItems = parseLines(form.actionItemsText);
      if (editingId) {
        await onUpdateMeeting(editingId, {
          title: form.title,
          dateKey: form.dateKey,
          timeLabel: form.timeLabel,
          meetingLink: form.meetingLink,
          agenda: form.agenda,
          summaryNotes: form.agenda || form.recap,
          recap: form.recap,
          decisions,
          actionItems,
          visibleToClient: form.visibleToClient,
        });
      } else {
        await onCreateMeeting({
          projectId: targetProjectId,
          title: form.title,
          dateKey: form.dateKey,
          timeLabel: form.timeLabel,
          meetingLink: form.meetingLink,
          agenda: form.agenda,
          summaryNotes: form.agenda || form.recap,
          recap: form.recap,
          decisions,
          actionItems,
          visibleToClient: form.visibleToClient,
        });
      }
      resetForm();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save meeting.');
    } finally {
      setSaving(false);
    }
  };

  const upcomingMeetings = useMemo(
    () =>
      meetings
        .filter((m) => m.dateKey >= todayKey)
        .sort((a, b) => `${a.dateKey} ${a.timeLabel}`.localeCompare(`${b.dateKey} ${b.timeLabel}`)),
    [meetings, todayKey]
  );

  const pastMeetings = useMemo(
    () =>
      meetings
        .filter((m) => m.dateKey < todayKey)
        .sort((a, b) => `${b.dateKey} ${b.timeLabel}`.localeCompare(`${a.dateKey} ${a.timeLabel}`)),
    [meetings, todayKey]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#23272D] dark:text-[#ECEFF2]">Meetings</h2>
          <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8]">
            Upcoming call agendas and past meeting recaps, decisions, and action items.
          </p>
        </div>

        {isManagerView && projects.length > 0 && (
          <button
            type="button"
            onClick={() => {
              if (showForm && !editingId) {
                resetForm();
              } else {
                setEditingId(null);
                setForm({
                  projectId: projects[0]?.id || '',
                  title: '',
                  dateKey: todayKey,
                  timeLabel: '10:00 AM',
                  meetingLink: '',
                  agenda: '',
                  recap: '',
                  decisionsText: '',
                  actionItemsText: '',
                  visibleToClient: true,
                });
                setShowForm(true);
              }
            }}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium ${PRIMARY_BTN_CLASS}`}
          >
            <Plus className="w-4 h-4" />
            <span>Schedule meeting</span>
          </button>
        )}
      </div>

      {isManagerView && showForm && (
        <form onSubmit={(e) => void handleSubmit(e)} className={`${CARD_CLASS} space-y-4`}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-semibold text-[#23272D] dark:text-[#ECEFF2]">
              {editingId ? 'Edit meeting & recap' : 'Schedule project meeting'}
            </h3>
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-medium text-[#5A626D] hover:text-[#23272D] dark:hover:text-[#ECEFF2]"
            >
              Cancel
            </button>
          </div>

          {errorMsg && (
            <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] dark:bg-[#2B1919] border border-[#B91C1C]/25 rounded-lg px-3 py-2">
              {errorMsg}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {!editingId && (
              <label className="space-y-1">
                <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                  Project
                </span>
                <select
                  value={form.projectId || projects[0]?.id || ''}
                  onChange={(e) => setForm({ ...form, projectId: e.target.value })}
                  className={INPUT_CLASS}
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className={`space-y-1 ${editingId ? 'sm:col-span-2' : ''}`}>
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Meeting title *
              </span>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Monthly Strategy Sync"
                className={INPUT_CLASS}
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">Date</span>
              <input
                type="date"
                value={form.dateKey}
                onChange={(e) => setForm({ ...form, dateKey: e.target.value })}
                className={INPUT_CLASS}
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">Time</span>
              <input
                type="text"
                value={form.timeLabel}
                onChange={(e) => setForm({ ...form, timeLabel: e.target.value })}
                placeholder="10:00 AM"
                className={INPUT_CLASS}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Video call link (optional)
              </span>
              <input
                type="url"
                value={form.meetingLink}
                onChange={(e) => setForm({ ...form, meetingLink: e.target.value })}
                placeholder="https://meet.google.com/..."
                className={INPUT_CLASS}
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Agenda
              </span>
              <input
                type="text"
                value={form.agenda}
                onChange={(e) => setForm({ ...form, agenda: e.target.value })}
                placeholder="Topics to cover during the call..."
                className={INPUT_CLASS}
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
              Recap summary (for past / completed calls)
            </span>
            <textarea
              rows={2}
              value={form.recap}
              onChange={(e) => setForm({ ...form, recap: e.target.value })}
              placeholder="Key summary from the session..."
              className={INPUT_CLASS}
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Decisions (one per line)
              </span>
              <textarea
                rows={3}
                value={form.decisionsText}
                onChange={(e) => setForm({ ...form, decisionsText: e.target.value })}
                placeholder="Approved launch palette&#10;Confirmed Tuesday posting cadence"
                className={INPUT_CLASS}
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Action items (one per line)
              </span>
              <textarea
                rows={3}
                value={form.actionItemsText}
                onChange={(e) => setForm({ ...form, actionItemsText: e.target.value })}
                placeholder="Client to share brand photos by Friday&#10;Team to upload draft deck"
                className={INPUT_CLASS}
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E1E4E7] dark:border-[#2D333C]">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#23272D] dark:text-[#ECEFF2] cursor-pointer">
              <input
                type="checkbox"
                checked={form.visibleToClient}
                onChange={(e) => setForm({ ...form, visibleToClient: e.target.checked })}
                className="accent-[#30465A]"
              />
              <span>Visible in client workspace</span>
            </label>

            <button
              type="submit"
              disabled={saving}
              className={`px-4 py-2 rounded-lg text-xs font-medium disabled:opacity-50 ${PRIMARY_BTN_CLASS}`}
            >
              {saving ? 'Saving...' : editingId ? 'Save changes' : 'Create meeting'}
            </button>
          </div>
        </form>
      )}

      {/* UPCOMING MEETINGS */}
      <section className="space-y-3" aria-label="Upcoming meetings">
        <div className="flex items-center gap-2">
          <CalendarDays className="w-4 h-4 text-[#30465A] dark:text-[#7DA1C4]" />
          <h3 className="text-base font-semibold text-[#23272D] dark:text-[#ECEFF2]">
            Upcoming Meetings ({upcomingMeetings.length})
          </h3>
        </div>

        {upcomingMeetings.length === 0 ? (
          <div className={`${CARD_CLASS} py-8 text-center`}>
            <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8]">
              No upcoming meetings scheduled right now.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {upcomingMeetings.map((m) => {
              const safeLink = sanitizeExternalUrl(m.meetingLink);
              const agendaText = m.agenda || m.summaryNotes;
              return (
                <div key={m.id} className={`${CARD_CLASS} flex flex-col justify-between gap-3`}>
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-[#F7F6F2] dark:bg-[#252A32] border border-[#E1E4E7] dark:border-[#2D333C] text-[11px] font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                            {m.projectName}
                          </span>
                          <span className="font-mono-tabular text-xs font-medium text-[#30465A] dark:text-[#7DA1C4]">
                            {m.dateKey}
                            {m.timeLabel ? ` · ${m.timeLabel}` : ''}
                          </span>
                        </div>
                        <h4 className="text-base font-semibold text-[#23272D] dark:text-[#ECEFF2] mt-1">
                          {m.title}
                        </h4>
                      </div>

                      {isManagerView && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEdit(m)}
                            title="Edit meeting"
                            className="p-1.5 rounded-lg text-[#5A626D] hover:text-[#23272D] dark:hover:text-[#ECEFF2]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void onUpdateMeeting(m.id, { visibleToClient: !m.visibleToClient })
                            }
                            title="Toggle client visibility"
                            className="p-1.5 rounded-lg text-[#5A626D] hover:text-[#30465A]"
                          >
                            {m.visibleToClient ? (
                              <Eye className="w-3.5 h-3.5 text-[#3B7A57]" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteMeeting(m.id)}
                            title="Delete meeting"
                            className="p-1.5 rounded-lg text-[#5A626D] hover:text-[#B91C1C]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {agendaText && (
                      <div className="text-xs text-[#5A626D] dark:text-[#A3ACB8] leading-relaxed">
                        <span className="font-semibold text-[#23272D] dark:text-[#ECEFF2]">
                          Agenda:{' '}
                        </span>
                        {agendaText}
                      </div>
                    )}
                  </div>

                  {safeLink && (
                    <div className="pt-2 border-t border-[#E1E4E7] dark:border-[#2D333C]">
                      <a
                        href={safeLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium ${PRIMARY_BTN_CLASS}`}
                      >
                        <span>Join call</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* PAST MEETINGS */}
      <section className="space-y-3" aria-label="Past meetings">
        <div className="flex items-center gap-2">
          <ListChecks className="w-4 h-4 text-[#30465A] dark:text-[#7DA1C4]" />
          <h3 className="text-base font-semibold text-[#23272D] dark:text-[#ECEFF2]">
            Past Meetings &amp; Recaps ({pastMeetings.length})
          </h3>
        </div>

        {pastMeetings.length === 0 ? (
          <div className={`${CARD_CLASS} py-8 text-center`}>
            <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8]">
              Past meeting recaps, decisions, and action items will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {pastMeetings.map((m) => {
              const decisions = m.decisions ?? [];
              const actionItems = m.actionItems ?? [];
              const recapText = m.recap || m.summaryNotes;
              return (
                <div key={m.id} className={`${CARD_CLASS} space-y-3`}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-[#F7F6F2] dark:bg-[#252A32] border border-[#E1E4E7] dark:border-[#2D333C] text-[11px] font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                          {m.projectName}
                        </span>
                        <span className="font-mono-tabular text-xs text-[#30465A] dark:text-[#7DA1C4]">
                          {m.dateKey}
                          {m.timeLabel ? ` · ${m.timeLabel}` : ''}
                        </span>
                        {isManagerView && !m.visibleToClient && (
                          <span className="px-2 py-0.5 rounded-md bg-[#F7F6F2] dark:bg-[#252A32] text-[11px] text-[#5A626D]">
                            Internal only
                          </span>
                        )}
                      </div>
                      <h4 className="text-base font-semibold text-[#23272D] dark:text-[#ECEFF2] mt-1">
                        {m.title}
                      </h4>
                    </div>

                    {isManagerView && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEdit(m)}
                          title="Edit recap"
                          className="p-1.5 rounded-lg text-[#5A626D] hover:text-[#23272D] dark:hover:text-[#ECEFF2]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void onUpdateMeeting(m.id, { visibleToClient: !m.visibleToClient })
                          }
                          title="Toggle client visibility"
                          className="p-1.5 rounded-lg text-[#5A626D] hover:text-[#30465A]"
                        >
                          {m.visibleToClient ? (
                            <Eye className="w-3.5 h-3.5 text-[#3B7A57]" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteMeeting(m.id)}
                          title="Delete meeting"
                          className="p-1.5 rounded-lg text-[#5A626D] hover:text-[#B91C1C]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {recapText && (
                    <p className="text-sm text-[#23272D] dark:text-[#ECEFF2] leading-relaxed whitespace-pre-wrap">
                      {recapText}
                    </p>
                  )}

                  {(decisions.length > 0 || actionItems.length > 0) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#E1E4E7] dark:border-[#2D333C]">
                      {decisions.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-xs font-semibold uppercase tracking-wider text-[#3B7A57] dark:text-[#66B588] flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Decisions</span>
                          </p>
                          <ul className="list-disc pl-4 space-y-1 text-xs text-[#23272D] dark:text-[#ECEFF2]">
                            {decisions.map((d, idx) => (
                              <li key={idx}>{d}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {actionItems.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-xs font-semibold uppercase tracking-wider text-[#30465A] dark:text-[#7DA1C4] flex items-center gap-1">
                            <ListChecks className="w-3.5 h-3.5" />
                            <span>Action Items</span>
                          </p>
                          <ul className="list-disc pl-4 space-y-1 text-xs text-[#23272D] dark:text-[#ECEFF2]">
                            {actionItems.map((a, idx) => (
                              <li key={idx}>{a}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
