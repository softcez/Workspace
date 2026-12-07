import React, { useEffect, useState } from 'react';
import { Calendar, Check, FileSpreadsheet, KeyRound, LogOut, Mail, RefreshCw, Unplug } from 'lucide-react';
import type { OAuthConnectOutcome } from '../firebase';
import { AuthUserSession, OptionalSectionId, ThemeMode, UserProfile } from '../types';

interface SettingsViewProps {
  user: AuthUserSession;
  profile: UserProfile;
  calendarConnected: boolean;
  gmailConnected: boolean;
  workspaceExtrasConnected: boolean;
  calendarActionMsg?: string | null;
  gmailActionMsg?: string | null;
  googleTaskLists: Array<{ id: string; title: string }>;
  googleTasksSyncMsg: string | null;
  onUpdateSettings: (partial: Partial<UserProfile>) => Promise<void>;
  onToggleHiddenSection: (section: OptionalSectionId) => Promise<void>;
  onConnectCalendar: () => Promise<void>;
  onDisconnectCalendar: () => Promise<void>;
  onConnectGmail: () => Promise<void>;
  onDisconnectGmail: () => Promise<void>;
  onConnectWorkspaceExtras: () => Promise<OAuthConnectOutcome>;
  onDisconnectWorkspaceExtras: () => void;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  onSyncGoogleTasks: (listId?: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onClose: () => void;
}

const COMMON_TIMEZONES = [
  'Asia/Jakarta',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Asia/Bangkok',
  'Asia/Manila',
  'Australia/Sydney',
  'Europe/London',
  'Europe/Paris',
  'America/New_York',
  'America/Los_Angeles',
  'UTC',
];

const OPTIONAL_SECTIONS: Array<{ id: OptionalSectionId; label: string }> = [
  { id: 'contentCalendar', label: 'Today’s content (Morning Brief)' },
  { id: 'monthlyGoals', label: 'Monthly goals (Morning Brief)' },
  { id: 'checkIn', label: 'Daily check-in (Sleep, mood, energy)' },
  { id: 'reminders', label: 'Reminders' },
  { id: 'brainDump', label: 'Brain dump notes' },
  { id: 'garden', label: 'Garden & rewards' },
];

const CARD_CLASS =
  'rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] p-6 shadow-[0_1px_3px_rgba(35,39,45,0.04)] dark:shadow-none';
const INPUT_CLASS =
  'w-full rounded-lg border border-[#D4D8DD] dark:border-[#373E49] bg-[#FFFFFF] dark:bg-[#15181C] text-[#23272D] dark:text-[#ECEFF2] placeholder:text-[#5A626D]/70 px-3 py-2 text-sm focus:outline-none focus:border-[#30465A] focus:ring-2 focus:ring-[#30465A]/20';
const PRIMARY_BTN_CLASS =
  'bg-[#30465A] text-[#FFFFFF] border border-[#30465A] hover:bg-[#253747] dark:bg-[#496987] dark:border-[#496987] dark:hover:bg-[#3B5771] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]';
const SECONDARY_BTN_CLASS =
  'border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] text-[#23272D] dark:text-[#ECEFF2] hover:border-[#30465A] dark:hover:border-[#496987] transition-colors';

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  profile,
  calendarConnected,
  gmailConnected,
  workspaceExtrasConnected,
  calendarActionMsg,
  gmailActionMsg,
  googleTaskLists,
  googleTasksSyncMsg,
  onUpdateSettings,
  onToggleHiddenSection,
  onConnectCalendar,
  onDisconnectCalendar,
  onConnectGmail,
  onDisconnectGmail,
  onConnectWorkspaceExtras,
  onDisconnectWorkspaceExtras,
  onChangePassword,
  onSyncGoogleTasks,
  onSignOut,
  onClose,
}) => {
  const [form, setForm] = useState({
    name: profile.name,
    city: profile.city,
    country: profile.country,
    timezone: profile.timezone || 'Asia/Jakarta',
    wakeTime: profile.wakeTime,
    bedTime: profile.bedTime,
    preferredRefreshTime: profile.preferredRefreshTime,
    theme: profile.theme,
    tasksSource: profile.tasksSource,
    googleTasksListId: profile.googleTasksListId || '@default',
    contentCalendarSheetUrl: profile.contentCalendarSheetUrl || '',
    contentCalendarRange: profile.contentCalendarRange || '',
    monthlyGoalsSourceType: profile.monthlyGoalsSourceType || 'none',
    monthlyGoalsSourceUrl: profile.monthlyGoalsSourceUrl || '',
    monthlyGoalsSheetRange: profile.monthlyGoalsSheetRange || '',
    xpPerTask: profile.xpPerTask,
    blossomsPerTask: profile.blossomsPerTask,
    xpPerRoutine: profile.xpPerRoutine,
    blossomsPerRoutine: profile.blossomsPerRoutine,
    showGardenBackdrop: profile.showGardenBackdrop,
    focusMinutes: profile.focusMinutes,
    breakMinutes: profile.breakMinutes,
  });

  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [extrasNotice, setExtrasNotice] = useState<string | null>(null);

  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      theme: profile.theme || 'light',
    }));
  }, [profile.theme]);

  const handleConnectExtras = async () => {
    setExtrasNotice(null);
    const outcome = await onConnectWorkspaceExtras();
    if (outcome.cancelled && outcome.errorMessage) {
      setExtrasNotice(outcome.errorMessage);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    if (pwForm.newPassword.length < 8) {
      setPwMsg({ ok: false, text: 'New password must be at least 8 characters.' });
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwMsg({ ok: false, text: 'New passwords do not match.' });
      return;
    }
    setPwBusy(true);
    try {
      await onChangePassword(pwForm.currentPassword, pwForm.newPassword);
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPwMsg({ ok: true, text: 'Password updated.' });
    } catch (err) {
      setPwMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to update password.',
      });
    } finally {
      setPwBusy(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdateSettings(form);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#23272D] dark:text-[#ECEFF2]">
            Settings &amp; Connections
          </h2>
          <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8]">
            Manage your account, optional Google integrations, planner preferences, and theme.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 ${SECONDARY_BTN_CLASS}`}
        >
          Back to dashboard
        </button>
      </div>

      {/* Account & Independent Google Connections */}
      <div className={`${CARD_CLASS} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[#23272D] dark:text-[#ECEFF2]">
              Account &amp; Workspace
            </h3>
            <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
              Signed in as <span className="font-mono-tabular font-semibold text-[#23272D] dark:text-[#ECEFF2]">@{user.username}</span>{' '}
              ({user.role === 'owner' ? 'Owner' : user.clientName || 'Client'})
            </p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#15181C] text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8] hover:text-[#B91C1C] hover:border-[#B91C1C] transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>

        {/* Independent Google Calendar */}
        <div className="rounded-lg bg-[#F7F6F2] dark:bg-[#252A32] border border-[#E1E4E7] dark:border-[#2D333C] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-sm font-medium text-[#23272D] dark:text-[#ECEFF2]">
              <Calendar className="w-4 h-4 text-[#30465A] dark:text-[#7DA1C4]" />
              <span>Google Calendar (read-only)</span>
            </div>
            <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
              {calendarConnected
                ? 'Connected for Your day schedule card.'
                : 'Optional — connect separately to display calendar events in Your day.'}
            </p>
            {calendarActionMsg && (
              <p className="text-xs text-[#B91C1C] dark:text-[#F87171] pt-1">{calendarActionMsg}</p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void onConnectCalendar()}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium ${
                calendarConnected ? SECONDARY_BTN_CLASS : PRIMARY_BTN_CLASS
              }`}
            >
              {calendarConnected ? 'Reconnect' : 'Connect Calendar'}
            </button>
            {calendarConnected && (
              <button
                type="button"
                onClick={() => void onDisconnectCalendar()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#5A626D] hover:text-[#B91C1C]"
              >
                <Unplug className="w-3.5 h-3.5" />
                <span>Disconnect</span>
              </button>
            )}
          </div>
        </div>

        {/* Independent Gmail */}
        <div className="rounded-lg bg-[#F7F6F2] dark:bg-[#252A32] border border-[#E1E4E7] dark:border-[#2D333C] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-sm font-medium text-[#23272D] dark:text-[#ECEFF2]">
              <Mail className="w-4 h-4 text-[#30465A] dark:text-[#7DA1C4]" />
              <span>Gmail (read-only)</span>
            </div>
            <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
              {gmailConnected
                ? 'Connected strictly read-only—messages are never modified or marked read.'
                : 'Optional — connect separately for the Emails to handle card.'}
            </p>
            {gmailActionMsg && (
              <p className="text-xs text-[#B91C1C] dark:text-[#F87171] pt-1">{gmailActionMsg}</p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void onConnectGmail()}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium ${
                gmailConnected ? SECONDARY_BTN_CLASS : PRIMARY_BTN_CLASS
              }`}
            >
              {gmailConnected ? 'Reconnect' : 'Connect Gmail'}
            </button>
            {gmailConnected && (
              <button
                type="button"
                onClick={() => void onDisconnectGmail()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#5A626D] hover:text-[#B91C1C]"
              >
                <Unplug className="w-3.5 h-3.5" />
                <span>Disconnect</span>
              </button>
            )}
          </div>
        </div>

        {/* Optional Google Docs / Sheets / Tasks */}
        <div className="rounded-lg bg-[#F7F6F2] dark:bg-[#252A32] border border-[#E1E4E7] dark:border-[#2D333C] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-sm font-medium text-[#23272D] dark:text-[#ECEFF2]">
              <FileSpreadsheet className="w-4 h-4 text-[#30465A] dark:text-[#7DA1C4]" />
              <span>Google Sheets, Docs &amp; Tasks (optional)</span>
            </div>
            <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
              {workspaceExtrasConnected
                ? 'Connected for linked content sheets, monthly goals docs, and Google Tasks.'
                : 'Connect only if using a content Sheet, goals Doc, or Google Tasks sync.'}
            </p>
            {extrasNotice && (
              <p className="text-xs text-[#B91C1C] dark:text-[#F87171] pt-1">{extrasNotice}</p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleConnectExtras()}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium ${SECONDARY_BTN_CLASS}`}
            >
              {workspaceExtrasConnected ? 'Reconnect' : 'Connect'}
            </button>
            {workspaceExtrasConnected && (
              <button
                type="button"
                onClick={onDisconnectWorkspaceExtras}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#5A626D] hover:text-[#B91C1C]"
              >
                <Unplug className="w-3.5 h-3.5" />
                <span>Disconnect</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Change Password */}
      <form onSubmit={(e) => void handlePasswordSubmit(e)} className={`${CARD_CLASS} space-y-4`}>
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-[#30465A] dark:text-[#7DA1C4]" />
          <h3 className="text-base font-semibold text-[#23272D] dark:text-[#ECEFF2]">
            Change Password
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="password"
            required
            value={pwForm.currentPassword}
            onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
            placeholder="Current password"
            autoComplete="current-password"
            className={INPUT_CLASS}
          />
          <input
            type="password"
            required
            minLength={8}
            value={pwForm.newPassword}
            onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
            placeholder="New password (8+ chars)"
            autoComplete="new-password"
            className={INPUT_CLASS}
          />
          <input
            type="password"
            required
            minLength={8}
            value={pwForm.confirmPassword}
            onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
            placeholder="Confirm new password"
            autoComplete="new-password"
            className={INPUT_CLASS}
          />
        </div>
        <div className="flex items-center justify-between gap-3">
          {pwMsg ? (
            <span
              className={`text-xs font-medium ${
                pwMsg.ok
                  ? 'text-[#3B7A57] dark:text-[#66B588]'
                  : 'text-[#B91C1C] dark:text-[#F87171]'
              }`}
            >
              {pwMsg.text}
            </span>
          ) : (
            <span />
          )}
          <button
            type="submit"
            disabled={pwBusy}
            className={`px-4 py-2 rounded-lg text-xs font-medium disabled:opacity-50 ${SECONDARY_BTN_CLASS}`}
          >
            {pwBusy ? 'Updating...' : 'Update password'}
          </button>
        </div>
      </form>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Profile & Schedule */}
        <div className={`${CARD_CLASS} space-y-4`}>
          <h3 className="text-base font-semibold text-[#23272D] dark:text-[#ECEFF2]">
            Profile, Location &amp; Hours
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">Name</span>
              <input
                type="text"
                required
                maxLength={80}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={INPUT_CLASS}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Timezone
              </span>
              <select
                value={COMMON_TIMEZONES.includes(form.timezone) ? form.timezone : 'custom'}
                onChange={(e) => {
                  if (e.target.value !== 'custom') {
                    setForm({ ...form, timezone: e.target.value });
                  }
                }}
                className={INPUT_CLASS}
              >
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
                {!COMMON_TIMEZONES.includes(form.timezone) && (
                  <option value="custom">{form.timezone}</option>
                )}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">City</span>
              <input
                type="text"
                maxLength={100}
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                placeholder="e.g. Jakarta or Bandung"
                className={INPUT_CLASS}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Country
              </span>
              <input
                type="text"
                maxLength={100}
                value={form.country}
                onChange={(e) => setForm({ ...form, country: e.target.value })}
                placeholder="e.g. Indonesia"
                className={INPUT_CLASS}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Wake-up time
              </span>
              <input
                type="time"
                value={form.wakeTime}
                onChange={(e) => setForm({ ...form, wakeTime: e.target.value })}
                className={INPUT_CLASS}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Bedtime
              </span>
              <input
                type="time"
                value={form.bedTime}
                onChange={(e) => setForm({ ...form, bedTime: e.target.value })}
                className={INPUT_CLASS}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Preferred morning refresh time
              </span>
              <input
                type="time"
                value={form.preferredRefreshTime}
                onChange={(e) => setForm({ ...form, preferredRefreshTime: e.target.value })}
                className={INPUT_CLASS}
              />
            </label>

            <div className="space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">Theme</span>
              <div className="flex items-center gap-1 p-1 bg-[#F7F6F2] dark:bg-[#15181C] border border-[#E1E4E7] dark:border-[#2D333C] rounded-lg">
                {(['light', 'dark', 'system'] as ThemeMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={form.theme === mode}
                    onClick={() => {
                      setForm((prev) => ({ ...prev, theme: mode }));
                      void onUpdateSettings({ theme: mode });
                    }}
                    className={`flex-1 py-1.5 rounded-md text-xs font-medium capitalize transition-colors ${
                      form.theme === mode
                        ? 'bg-[#30465A] text-[#FFFFFF] dark:bg-[#496987]'
                        : 'text-[#5A626D] dark:text-[#A3ACB8] hover:text-[#23272D] dark:hover:text-[#ECEFF2]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Tasks & External Sources */}
        <div className={`${CARD_CLASS} space-y-4`}>
          <h3 className="text-base font-semibold text-[#23272D] dark:text-[#ECEFF2]">
            Tasks, Content Calendar &amp; Monthly Goals Sources
          </h3>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="space-y-1 flex-1 min-w-[200px]">
                <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                  Tasks source
                </span>
                <select
                  value={form.tasksSource}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      tasksSource: e.target.value as 'planner' | 'google_tasks',
                    })
                  }
                  className={INPUT_CLASS}
                >
                  <option value="planner">This planner (synced)</option>
                  <option value="google_tasks">Google Tasks + this planner</option>
                </select>
              </label>

              {form.tasksSource === 'google_tasks' && (
                <div className="flex items-end gap-2">
                  {googleTaskLists.length > 0 && (
                    <label className="space-y-1">
                      <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                        Task list
                      </span>
                      <select
                        value={form.googleTasksListId}
                        onChange={(e) => setForm({ ...form, googleTasksListId: e.target.value })}
                        className={INPUT_CLASS}
                      >
                        <option value="@default">Default list</option>
                        {googleTaskLists.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.title}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <button
                    type="button"
                    onClick={() => void onSyncGoogleTasks(form.googleTasksListId)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${SECONDARY_BTN_CLASS}`}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Import from Google Tasks</span>
                  </button>
                </div>
              )}
            </div>
            {googleTasksSyncMsg && (
              <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">{googleTasksSyncMsg}</p>
            )}

            <div className="pt-2 border-t border-[#E1E4E7] dark:border-[#2D333C] grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                  Optional content calendar Google Sheet URL or ID
                </span>
                <input
                  type="text"
                  maxLength={400}
                  value={form.contentCalendarSheetUrl}
                  onChange={(e) => setForm({ ...form, contentCalendarSheetUrl: e.target.value })}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className={INPUT_CLASS}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                  Sheet range (optional)
                </span>
                <input
                  type="text"
                  maxLength={60}
                  value={form.contentCalendarRange}
                  onChange={(e) => setForm({ ...form, contentCalendarRange: e.target.value })}
                  placeholder="e.g. Calendar!A1:G100"
                  className={INPUT_CLASS}
                />
              </label>
            </div>

            <div className="pt-2 border-t border-[#E1E4E7] dark:border-[#2D333C] grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                  Optional monthly goals source
                </span>
                <select
                  value={form.monthlyGoalsSourceType}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      monthlyGoalsSourceType: e.target.value as 'none' | 'google_doc' | 'google_sheet',
                    })
                  }
                  className={INPUT_CLASS}
                >
                  <option value="none">None</option>
                  <option value="google_doc">Google Doc</option>
                  <option value="google_sheet">Google Sheet</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                  Doc / Sheet URL or ID
                </span>
                <input
                  type="text"
                  maxLength={400}
                  value={form.monthlyGoalsSourceUrl}
                  onChange={(e) => setForm({ ...form, monthlyGoalsSourceUrl: e.target.value })}
                  placeholder="Paste URL or ID"
                  disabled={form.monthlyGoalsSourceType === 'none'}
                  className={`${INPUT_CLASS} disabled:opacity-50 disabled:cursor-not-allowed`}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                  Sheet range (if Sheet)
                </span>
                <input
                  type="text"
                  maxLength={60}
                  value={form.monthlyGoalsSheetRange}
                  onChange={(e) => setForm({ ...form, monthlyGoalsSheetRange: e.target.value })}
                  placeholder="e.g. Goals!A1:B20"
                  disabled={form.monthlyGoalsSourceType !== 'google_sheet'}
                  className={`${INPUT_CLASS} disabled:opacity-50 disabled:cursor-not-allowed`}
                />
              </label>
            </div>
          </div>
        </div>

        {/* Optional Sections Visibility */}
        <div className={`${CARD_CLASS} space-y-3`}>
          <h3 className="text-base font-semibold text-[#23272D] dark:text-[#ECEFF2]">
            Show or Hide Optional Sections
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {OPTIONAL_SECTIONS.map((sec) => {
              const isHidden = profile.hiddenSections?.includes(sec.id);
              return (
                <label
                  key={sec.id}
                  className="flex items-center gap-2.5 p-2.5 rounded-lg border border-[#E1E4E7] dark:border-[#2D333C] cursor-pointer hover:border-[#30465A] hover:bg-[#F7F6F2] dark:hover:bg-[#252A32] transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={!isHidden}
                    onChange={() => void onToggleHiddenSection(sec.id)}
                    className="accent-[#30465A] w-4 h-4"
                  />
                  <span className="text-sm text-[#23272D] dark:text-[#ECEFF2]">{sec.label}</span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Focus Timer & Rewards Config */}
        <div className={`${CARD_CLASS} space-y-4`}>
          <h3 className="text-base font-semibold text-[#23272D] dark:text-[#ECEFF2]">
            Focus Timer &amp; Garden Rewards
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Focus duration (min)
              </span>
              <input
                type="number"
                min={1}
                max={180}
                value={form.focusMinutes}
                onChange={(e) => setForm({ ...form, focusMinutes: Number(e.target.value) })}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Break duration (min)
              </span>
              <input
                type="number"
                min={1}
                max={60}
                value={form.breakMinutes}
                onChange={(e) => setForm({ ...form, breakMinutes: Number(e.target.value) })}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                XP per task
              </span>
              <input
                type="number"
                min={0}
                max={500}
                value={form.xpPerTask}
                onChange={(e) => setForm({ ...form, xpPerTask: Number(e.target.value) })}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Blossoms per task
              </span>
              <input
                type="number"
                min={0}
                max={100}
                value={form.blossomsPerTask}
                onChange={(e) => setForm({ ...form, blossomsPerTask: Number(e.target.value) })}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                XP per routine
              </span>
              <input
                type="number"
                min={0}
                max={500}
                value={form.xpPerRoutine}
                onChange={(e) => setForm({ ...form, xpPerRoutine: Number(e.target.value) })}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Blossoms per routine
              </span>
              <input
                type="number"
                min={0}
                max={100}
                value={form.blossomsPerRoutine}
                onChange={(e) => setForm({ ...form, blossomsPerRoutine: Number(e.target.value) })}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </label>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3">
          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#3B7A57] dark:text-[#66B588]">
              <Check className="w-3.5 h-3.5" />
              Settings saved
            </span>
          )}
          <button
            type="submit"
            disabled={saving}
            className={`px-6 py-2 rounded-lg text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed ${PRIMARY_BTN_CLASS}`}
          >
            {saving ? 'Saving...' : 'Save settings'}
          </button>
        </div>
      </form>
    </div>
  );
};
