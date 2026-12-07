import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch, apiJson, registerUnauthorizedHandler, setSessionToken } from '../api/client';
import {
  clearCalendarAccessToken,
  clearGmailAccessToken,
  clearWorkspaceAccessToken,
  connectGoogleCalendar,
  connectGoogleGmail,
  connectGoogleWorkspaceExtras,
  disconnectAllGooglePopupAuth,
  getCalendarAccessToken,
  getGmailAccessToken,
  getWorkspaceAccessToken,
} from '../firebase';
import {
  AuthUserSession,
  BrainDumpNote,
  DailyLog,
  FocusTimerState,
  GardenState,
  MorningBrief,
  OptionalSectionId,
  PlannerTask,
  PriorityLevel,
  RecurrenceType,
  ReminderItem,
  RewardHistoryEntry,
  RoutineItem,
  RoutinePeriod,
  SyncStatus,
  UserProfile,
} from '../types';
import { getDateKeyInTimezone, getLocalClockParts } from '../utils/time';

export function usePlannerSync(viewDateKey: string, onDateKeyInit: (todayKey: string) => void) {
  const [user, setUser] = useState<AuthUserSession | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [ownerInitialized, setOwnerInitialized] = useState(true);

  const [calendarConnected, setCalendarConnected] = useState(false);
  const [gmailConnected, setGmailConnected] = useState(false);
  const [workspaceExtrasConnected, setWorkspaceExtrasConnected] = useState(false);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [tasks, setTasks] = useState<PlannerTask[]>([]);
  const [routines, setRoutines] = useState<RoutineItem[]>([]);
  const [dailyLog, setDailyLog] = useState<DailyLog | null>(null);
  const [morningBrief, setMorningBrief] = useState<MorningBrief | null>(null);
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [notes, setNotes] = useState<BrainDumpNote[]>([]);
  const [focusTimer, setFocusTimer] = useState<FocusTimerState | null>(null);
  const [garden, setGarden] = useState<GardenState | null>(null);
  const [rewardHistory, setRewardHistory] = useState<RewardHistoryEntry[]>([]);

  const [pendingOps, setPendingOps] = useState(0);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isRefreshingBrief, setIsRefreshingBrief] = useState(false);
  const [briefRefreshError, setBriefRefreshError] = useState<string | null>(null);
  const [calendarActionMsg, setCalendarActionMsg] = useState<string | null>(null);
  const [gmailActionMsg, setGmailActionMsg] = useState<string | null>(null);
  const [googleTaskLists, setGoogleTaskLists] = useState<Array<{ id: string; title: string }>>([]);
  const [googleTasksSyncMsg, setGoogleTasksSyncMsg] = useState<string | null>(null);

  const initializedTodayRef = useRef(false);
  const autoRefreshedDateRef = useRef<string | null>(null);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const clearSignedInState = useCallback(() => {
    setUser(null);
    setProfile(null);
    setTasks([]);
    setRoutines([]);
    setDailyLog(null);
    setMorningBrief(null);
    setReminders([]);
    setNotes([]);
    setFocusTimer(null);
    setGarden(null);
    setRewardHistory([]);
    setCalendarConnected(false);
    setGmailConnected(false);
    setWorkspaceExtrasConnected(false);
    setSessionToken(null);
    initializedTodayRef.current = false;
    autoRefreshedDateRef.current = null;
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      clearSignedInState();
    });
    return () => registerUnauthorizedHandler(null);
  }, [clearSignedInState]);

  const checkBootstrapAndSession = useCallback(async () => {
    setAuthLoading(true);
    try {
      const bootRes = await apiFetch('/api/auth/bootstrap-status');
      if (bootRes.ok) {
        const boot = (await bootRes.json()) as { ownerInitialized?: boolean };
        setOwnerInitialized(Boolean(boot.ownerInitialized));
      }
      const meRes = await apiFetch('/api/auth/me');
      if (meRes.ok) {
        const data = (await meRes.json()) as { user?: AuthUserSession };
        if (data.user) {
          setUser(data.user);
        } else {
          clearSignedInState();
        }
      } else {
        clearSignedInState();
      }
    } catch {
      clearSignedInState();
    } finally {
      setAuthLoading(false);
    }
  }, [clearSignedInState]);

  useEffect(() => {
    void checkBootstrapAndSession();
  }, [checkBootstrapAndSession]);

  const trackMutation = useCallback(async <T,>(fn: () => Promise<T>): Promise<T> => {
    setPendingOps((c) => c + 1);
    setSyncError(null);
    try {
      return await fn();
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Sync failed');
      throw err;
    } finally {
      setPendingOps((c) => Math.max(0, c - 1));
    }
  }, []);

  const loadPlannerState = useCallback(
    async (dateKeyParam: string) => {
      if (!user) return;
      try {
        const data = await apiJson<{
          profile: UserProfile;
          tasks: PlannerTask[];
          routines: RoutineItem[];
          dailyLog: DailyLog;
          morningBrief: MorningBrief | null;
          reminders: ReminderItem[];
          notes: BrainDumpNote[];
          focusTimer: FocusTimerState;
          garden: GardenState;
          rewardHistory: RewardHistoryEntry[];
        }>(`/api/planner/state?dateKey=${encodeURIComponent(dateKeyParam)}`);

        setProfile(data.profile);
        setTasks(data.tasks ?? []);
        setRoutines(data.routines ?? []);
        setDailyLog(data.dailyLog ?? null);
        setMorningBrief(data.morningBrief ?? null);
        setReminders(data.reminders ?? []);
        setNotes(data.notes ?? []);
        setFocusTimer(data.focusTimer ?? null);
        setGarden(data.garden ?? null);
        setRewardHistory(data.rewardHistory ?? []);

        if (!initializedTodayRef.current && data.profile) {
          initializedTodayRef.current = true;
          onDateKeyInit(getDateKeyInTimezone(data.profile.timezone || 'Asia/Jakarta'));
        }
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Failed to load planner');
      }
    },
    [user, onDateKeyInit]
  );

  useEffect(() => {
    if (!user || !viewDateKey) return;
    void loadPlannerState(viewDateKey);
  }, [user, viewDateKey, loadPlannerState]);

  const timezone = profile?.timezone || 'Asia/Jakarta';
  const todayKey = useMemo(() => getDateKeyInTimezone(timezone), [timezone]);
  const isManager = user?.role === 'owner';

  // Auth Actions
  const loginWithPassword = useCallback(async (username: string, password: string) => {
    const res = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      token?: string;
      user?: AuthUserSession;
      error?: string;
    };
    if (!res.ok || !json.user) {
      throw new Error(json.error || 'Sign-in failed.');
    }
    if (json.token) setSessionToken(json.token);
    setOwnerInitialized(true);
    setUser(json.user);
    return json.user;
  }, []);

  const setupOwnerAccount = useCallback(
    async (input: { setupCode?: string; idToken?: string; password: string; displayName?: string }) => {
      const res = await apiFetch('/api/auth/owner-setup', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      const json = (await res.json().catch(() => ({}))) as {
        token?: string;
        user?: AuthUserSession;
        error?: string;
      };
      if (!res.ok || !json.user) {
        throw new Error(json.error || 'Owner setup failed.');
      }
      if (json.token) setSessionToken(json.token);
      setOwnerInitialized(true);
      setUser(json.user);
      return json.user;
    },
    []
  );

  const migrateGoogleAccount = useCallback(
    async (input: { idToken: string; username: string; password: string }) => {
      const res = await apiFetch('/api/auth/migrate-google', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      const json = (await res.json().catch(() => ({}))) as {
        token?: string;
        user?: AuthUserSession;
        error?: string;
      };
      if (!res.ok || !json.user) {
        throw new Error(json.error || 'Google migration failed.');
      }
      if (json.token) setSessionToken(json.token);
      if (json.user.role === 'owner') setOwnerInitialized(true);
      setUser(json.user);
      return json.user;
    },
    []
  );

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    await apiJson('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  }, []);

  const handleSignOut = useCallback(async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    await disconnectAllGooglePopupAuth();
    clearSignedInState();
  }, [clearSignedInState]);

  // Settings & Planner Mutations
  const updateSettings = useCallback(
    async (partial: Partial<UserProfile>) => {
      if (!user) return;
      setProfile((prev) => (prev ? { ...prev, ...partial } : prev));
      await trackMutation(async () => {
        const res = await apiJson<{ profile: UserProfile }>('/api/planner/profile', {
          method: 'PATCH',
          body: JSON.stringify(partial),
        });
        setProfile(res.profile);
      });
    },
    [user, trackMutation]
  );

  const toggleHiddenSection = useCallback(
    async (section: OptionalSectionId) => {
      if (!profile) return;
      const current = profile.hiddenSections ?? [];
      const next = current.includes(section)
        ? current.filter((s) => s !== section)
        : [...current, section];
      await updateSettings({ hiddenSections: next });
    },
    [profile, updateSettings]
  );

  const addTask = useCallback(
    async (input: {
      title: string;
      priority?: PriorityLevel;
      estimatedMinutes?: number;
      dueDate?: string;
      isTop3?: boolean;
      recurrence?: RecurrenceType;
      customDays?: number[];
      notes?: string;
      externalSource?: 'planner' | 'google_tasks';
      externalTaskId?: string;
      externalListId?: string;
      externalSynced?: boolean;
    }): Promise<string | null> => {
      if (!user) return null;
      const cleanTitle = input.title.trim().slice(0, 240);
      if (!cleanTitle) return null;
      const top3Count = tasks.filter(
        (t) => t.isTop3 && (!t.top3Date || t.top3Date === viewDateKey)
      ).length;
      const shouldPinTop3 = Boolean(input.isTop3) && top3Count < 3;

      return trackMutation(async () => {
        const res = await apiJson<{ task: PlannerTask }>('/api/planner/tasks', {
          method: 'POST',
          body: JSON.stringify({
            ...input,
            title: cleanTitle,
            dueDate: input.dueDate ?? viewDateKey,
            isTop3: shouldPinTop3,
            top3Order: shouldPinTop3 ? top3Count + 1 : 0,
            top3Date: shouldPinTop3 ? viewDateKey : '',
          }),
        });
        setTasks((prev) => [...prev, res.task]);
        return res.task.id;
      });
    },
    [user, tasks, viewDateKey, trackMutation]
  );

  const updateTask = useCallback(
    async (taskId: string, updates: Partial<PlannerTask>) => {
      if (!user) return;
      await trackMutation(async () => {
        const res = await apiJson<{ task: PlannerTask }>(
          `/api/planner/tasks/${encodeURIComponent(taskId)}`,
          {
            method: 'PATCH',
            body: JSON.stringify({ ...updates, rewardDateKey: viewDateKey }),
          }
        );
        setTasks((prev) => prev.map((t) => (t.id === taskId ? res.task : t)));
      });
    },
    [user, viewDateKey, trackMutation]
  );

  const deleteTask = useCallback(
    async (taskId: string) => {
      if (!user) return;
      await trackMutation(async () => {
        await apiJson(`/api/planner/tasks/${encodeURIComponent(taskId)}`, {
          method: 'DELETE',
        });
        setTasks((prev) => prev.filter((t) => t.id !== taskId));
      });
    },
    [user, trackMutation]
  );

  const toggleTaskComplete = useCallback(
    async (task: PlannerTask, writeBackExternal: boolean = false) => {
      if (!user || !profile) return;
      await trackMutation(async () => {
        if (task.recurrence === 'once') {
          const nextCompleted = !task.completed;
          let externalSynced = task.externalSynced;
          if (writeBackExternal && task.externalSource === 'google_tasks' && task.externalTaskId) {
            const wsToken = getWorkspaceAccessToken();
            if (wsToken) {
              const gRes = await apiFetch('/api/google-tasks/sync-complete', {
                method: 'POST',
                headers: { 'X-Workspace-Token': wsToken },
                body: JSON.stringify({
                  listId: task.externalListId || '@default',
                  taskId: task.externalTaskId,
                  completed: nextCompleted,
                }),
              });
              externalSynced = gRes.ok;
            } else {
              externalSynced = false;
            }
          }
          const res = await apiJson<{ task: PlannerTask }>(
            `/api/planner/tasks/${encodeURIComponent(task.id)}`,
            {
              method: 'PATCH',
              body: JSON.stringify({
                completed: nextCompleted,
                completedDate: nextCompleted ? viewDateKey : '',
                externalSynced,
                rewardDateKey: viewDateKey,
              }),
            }
          );
          setTasks((prev) => prev.map((t) => (t.id === task.id ? res.task : t)));
          if (nextCompleted) {
            void loadPlannerState(viewDateKey);
          }
        } else {
          const currentIds = dailyLog?.completedRecurringTaskIds ?? [];
          const nextDone = !currentIds.includes(task.id);
          const nextIds = nextDone
            ? [...currentIds, task.id].slice(-100)
            : currentIds.filter((id) => id !== task.id);

          const res = await apiJson<{ dailyLog: DailyLog }>(
            `/api/planner/daily-logs/${encodeURIComponent(viewDateKey)}`,
            {
              method: 'PATCH',
              body: JSON.stringify({
                completedRecurringTaskIds: nextIds,
                rewardClaim: nextDone
                  ? {
                      rewardKey: `rtask:${task.id}:${viewDateKey}`,
                      label: `Completed: ${task.title}`,
                      kind: 'task',
                    }
                  : undefined,
              }),
            }
          );
          setDailyLog(res.dailyLog);
          if (nextDone) void loadPlannerState(viewDateKey);
        }
      });
    },
    [user, profile, viewDateKey, dailyLog, trackMutation, loadPlannerState]
  );

  const toggleRoutineComplete = useCallback(
    async (routine: RoutineItem) => {
      if (!user || !profile) return;
      await trackMutation(async () => {
        const currentIds = dailyLog?.completedRoutineIds ?? [];
        const nextDone = !currentIds.includes(routine.id);
        const nextIds = nextDone
          ? [...currentIds, routine.id].slice(-100)
          : currentIds.filter((id) => id !== routine.id);
        const res = await apiJson<{ dailyLog: DailyLog }>(
          `/api/planner/daily-logs/${encodeURIComponent(viewDateKey)}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              completedRoutineIds: nextIds,
              rewardClaim: nextDone
                ? {
                    rewardKey: `routine:${routine.id}:${viewDateKey}`,
                    label: `Routine: ${routine.title}`,
                    kind: 'routine',
                  }
                : undefined,
            }),
          }
        );
        setDailyLog(res.dailyLog);
        if (nextDone) void loadPlannerState(viewDateKey);
      });
    },
    [user, profile, viewDateKey, dailyLog, trackMutation, loadPlannerState]
  );

  const addRoutineItem = useCallback(
    async (period: RoutinePeriod, title: string, time: string) => {
      if (!user || !title.trim()) return;
      await trackMutation(async () => {
        const res = await apiJson<{ routine: RoutineItem }>('/api/planner/routines', {
          method: 'POST',
          body: JSON.stringify({ period, title, time }),
        });
        setRoutines((prev) => [...prev, res.routine]);
      });
    },
    [user, trackMutation]
  );

  const updateRoutineItem = useCallback(
    async (id: string, updates: Partial<Pick<RoutineItem, 'title' | 'time' | 'period'>>) => {
      if (!user) return;
      await trackMutation(async () => {
        const res = await apiJson<{ routine: RoutineItem }>(
          `/api/planner/routines/${encodeURIComponent(id)}`,
          {
            method: 'PATCH',
            body: JSON.stringify(updates),
          }
        );
        setRoutines((prev) => prev.map((r) => (r.id === id ? res.routine : r)));
      });
    },
    [user, trackMutation]
  );

  const deleteRoutineItem = useCallback(
    async (id: string) => {
      if (!user) return;
      await trackMutation(async () => {
        await apiJson(`/api/planner/routines/${encodeURIComponent(id)}`, { method: 'DELETE' });
        setRoutines((prev) => prev.filter((r) => r.id !== id));
      });
    },
    [user, trackMutation]
  );

  const updateCheckIn = useCallback(
    async (
      updates: Partial<Pick<DailyLog, 'sleepHours' | 'mood' | 'energy' | 'lowEnergyMode' | 'medsStatus'>>
    ) => {
      if (!user) return;
      await trackMutation(async () => {
        const res = await apiJson<{ dailyLog: DailyLog }>(
          `/api/planner/daily-logs/${encodeURIComponent(viewDateKey)}`,
          {
            method: 'PATCH',
            body: JSON.stringify(updates),
          }
        );
        setDailyLog(res.dailyLog);
      });
    },
    [user, viewDateKey, trackMutation]
  );

  const addReminder = useCallback(
    async (title: string, dateKey: string, recurrence: ReminderItem['recurrence']) => {
      if (!user || !title.trim()) return;
      await trackMutation(async () => {
        const res = await apiJson<{ reminder: ReminderItem }>('/api/planner/reminders', {
          method: 'POST',
          body: JSON.stringify({ title, dateKey, recurrence }),
        });
        setReminders((prev) => [...prev, res.reminder]);
      });
    },
    [user, trackMutation]
  );

  const toggleReminder = useCallback(
    async (reminder: ReminderItem, dateKey: string) => {
      if (!user) return;
      await trackMutation(async () => {
        const payload =
          reminder.recurrence === 'once'
            ? { completed: !reminder.completed }
            : {
                completedDates: reminder.completedDates.includes(dateKey)
                  ? reminder.completedDates.filter((d) => d !== dateKey)
                  : [...reminder.completedDates, dateKey].slice(-100),
              };
        const res = await apiJson<{ reminder: ReminderItem }>(
          `/api/planner/reminders/${encodeURIComponent(reminder.id)}`,
          {
            method: 'PATCH',
            body: JSON.stringify(payload),
          }
        );
        setReminders((prev) => prev.map((r) => (r.id === reminder.id ? res.reminder : r)));
      });
    },
    [user, trackMutation]
  );

  const deleteReminder = useCallback(
    async (id: string) => {
      if (!user) return;
      await trackMutation(async () => {
        await apiJson(`/api/planner/reminders/${encodeURIComponent(id)}`, { method: 'DELETE' });
        setReminders((prev) => prev.filter((r) => r.id !== id));
      });
    },
    [user, trackMutation]
  );

  const addNote = useCallback(
    async (content: string) => {
      if (!user || !content.trim()) return;
      await trackMutation(async () => {
        const res = await apiJson<{ note: BrainDumpNote }>('/api/planner/notes', {
          method: 'POST',
          body: JSON.stringify({ content }),
        });
        setNotes((prev) => [res.note, ...prev]);
      });
    },
    [user, trackMutation]
  );

  const updateNote = useCallback(
    async (id: string, content: string, convertedTaskId?: string) => {
      if (!user || !content.trim()) return;
      await trackMutation(async () => {
        const res = await apiJson<{ note: BrainDumpNote }>(
          `/api/planner/notes/${encodeURIComponent(id)}`,
          {
            method: 'PATCH',
            body: JSON.stringify({ content, convertedTaskId }),
          }
        );
        setNotes((prev) => prev.map((n) => (n.id === id ? res.note : n)));
      });
    },
    [user, trackMutation]
  );

  const deleteNote = useCallback(
    async (id: string) => {
      if (!user) return;
      await trackMutation(async () => {
        await apiJson(`/api/planner/notes/${encodeURIComponent(id)}`, { method: 'DELETE' });
        setNotes((prev) => prev.filter((n) => n.id !== id));
      });
    },
    [user, trackMutation]
  );

  const convertNoteToTask = useCallback(
    async (note: BrainDumpNote) => {
      const taskId = await addTask({
        title: note.content.split('\n')[0].slice(0, 200),
        notes: note.content,
        dueDate: viewDateKey,
        priority: 'medium',
      });
      if (taskId) {
        await updateNote(note.id, note.content, taskId);
      }
    },
    [addTask, updateNote, viewDateKey]
  );

  const updateFocusTimer = useCallback(
    async (next: Partial<FocusTimerState>) => {
      if (!user) return;
      await trackMutation(async () => {
        const res = await apiJson<{ focusTimer: FocusTimerState }>('/api/planner/focus', {
          method: 'PATCH',
          body: JSON.stringify(next),
        });
        setFocusTimer(res.focusTimer);
      });
    },
    [user, trackMutation]
  );

  const unlockGardenDecoration = useCallback(
    async (itemId: string, name: string, cost: number) => {
      if (!user || !garden) return;
      await trackMutation(async () => {
        const res = await apiJson<{ garden: GardenState }>('/api/planner/garden/unlock', {
          method: 'POST',
          body: JSON.stringify({ itemId, name, cost, dateKey: todayKey }),
        });
        setGarden(res.garden);
        void loadPlannerState(viewDateKey);
      });
    },
    [user, garden, todayKey, viewDateKey, trackMutation, loadPlannerState]
  );

  const toggleGardenDecoration = useCallback(
    async (itemId: string) => {
      if (!user || !garden) return;
      await trackMutation(async () => {
        const res = await apiJson<{ garden: GardenState }>('/api/planner/garden/toggle', {
          method: 'POST',
          body: JSON.stringify({ itemId }),
        });
        setGarden(res.garden);
      });
    },
    [user, garden, trackMutation]
  );

  const syncFromGoogleTasks = useCallback(
    async (listId?: string) => {
      const wsToken = getWorkspaceAccessToken();
      if (!wsToken || !user) {
        setGoogleTasksSyncMsg('Connect Google Docs/Sheets/Tasks in Settings first.');
        return;
      }
      const targetList = listId || profile?.googleTasksListId || '@default';
      try {
        setGoogleTasksSyncMsg('Syncing Google Tasks...');
        const listsRes = await apiFetch('/api/google-tasks/lists', {
          headers: { 'X-Workspace-Token': wsToken },
        });
        if (listsRes.ok) {
          const listsJson = (await listsRes.json()) as { items?: Array<{ id: string; title: string }> };
          if (listsJson.items) setGoogleTaskLists(listsJson.items);
        }

        const tasksRes = await apiFetch(
          `/api/google-tasks/tasks?listId=${encodeURIComponent(targetList)}`,
          { headers: { 'X-Workspace-Token': wsToken } }
        );
        if (!tasksRes.ok) {
          throw new Error('Could not read Google Tasks. Please reconnect in Settings.');
        }
        const tasksJson = (await tasksRes.json()) as {
          items?: Array<{ id: string; title?: string; notes?: string; due?: string; status?: string }>;
        };

        const existingExtIds = new Set(tasks.map((t) => t.externalTaskId).filter(Boolean));
        let importedCount = 0;
        for (const gt of tasksJson.items ?? []) {
          if (!gt.title?.trim() || existingExtIds.has(gt.id)) continue;
          const isDone = gt.status === 'completed';
          const due = gt.due ? gt.due.slice(0, 10) : todayKey;
          await addTask({
            title: gt.title.trim().slice(0, 240),
            priority: 'medium',
            dueDate: due,
            notes: (gt.notes || '').slice(0, 1000),
            externalSource: 'google_tasks',
            externalTaskId: gt.id,
            externalListId: targetList,
            externalSynced: true,
          });
          if (isDone) {
            // Keep imported status clean
          }
          importedCount += 1;
        }
        setGoogleTasksSyncMsg(`Synced from Google Tasks (${importedCount} new).`);
      } catch (err) {
        setGoogleTasksSyncMsg(err instanceof Error ? err.message : 'Google Tasks sync failed.');
      }
    },
    [user, profile, tasks, todayKey, addTask]
  );

  // Brief Refresh (all sources or scoped subset so Calendar & Gmail stay strictly independent)
  const refreshBrief = useCallback(
    async (
      targetDateKey: string = viewDateKey,
      sources?: Array<'weather' | 'calendar' | 'gmail' | 'content' | 'goals' | 'priorities'>
    ) => {
      if (!user || !profile) return;
      setIsRefreshingBrief(true);
      setBriefRefreshError(null);
      try {
        const headers: Record<string, string> = {};
        const calTok = getCalendarAccessToken();
        const gmailTok = getGmailAccessToken();
        const wsTok = getWorkspaceAccessToken();
        if (calTok) headers['X-Calendar-Token'] = calTok;
        if (gmailTok) headers['X-Gmail-Token'] = gmailTok;
        if (wsTok) headers['X-Workspace-Token'] = wsTok;

        const payload = await apiJson<MorningBrief & { errors?: Record<string, string> }>(
          '/api/brief/refresh',
          {
            method: 'POST',
            headers,
            body: JSON.stringify({
              dateKey: targetDateKey,
              timezone: profile.timezone,
              city: profile.city,
              country: profile.country,
              name: profile.name,
              sources,
              tasks: tasks.map((t) => ({
                id: t.id,
                title: t.title,
                priority: t.priority,
                dueDate: t.dueDate,
                completed: t.completed,
              })),
              contentCalendarSheetUrl: profile.contentCalendarSheetUrl,
              contentCalendarRange: profile.contentCalendarRange,
              monthlyGoalsSourceType: profile.monthlyGoalsSourceType,
              monthlyGoalsSourceUrl: profile.monthlyGoalsSourceUrl,
              monthlyGoalsSheetRange: profile.monthlyGoalsSheetRange,
            }),
          }
        );
        setMorningBrief(payload);
      } catch (err) {
        setBriefRefreshError(err instanceof Error ? err.message : 'Could not refresh brief.');
      } finally {
        setIsRefreshingBrief(false);
      }
    },
    [user, profile, tasks, viewDateKey]
  );

  // Independent Calendar Connection (Your day card)
  const connectCalendarCard = useCallback(async () => {
    setCalendarActionMsg(null);
    const outcome = await connectGoogleCalendar();
    if (outcome.cancelled || !outcome.accessToken) {
      setCalendarActionMsg(outcome.errorMessage || 'Google Calendar connection was not completed.');
      return;
    }
    setCalendarConnected(true);
    await refreshBrief(viewDateKey, ['calendar', 'priorities']);
  }, [viewDateKey, refreshBrief]);

  const disconnectCalendarCard = useCallback(async () => {
    clearCalendarAccessToken();
    setCalendarConnected(false);
    setCalendarActionMsg(null);
    try {
      const res = await apiJson<{ morningBrief: MorningBrief | null }>(
        '/api/brief/disconnect-source',
        {
          method: 'POST',
          body: JSON.stringify({ dateKey: viewDateKey, source: 'calendar' }),
        }
      );
      if (res.morningBrief) setMorningBrief(res.morningBrief);
    } catch {
      // ignore local clear
    }
  }, [viewDateKey]);

  // Independent Gmail Connection (Emails to handle card)
  const connectGmailCard = useCallback(async () => {
    setGmailActionMsg(null);
    const outcome = await connectGoogleGmail();
    if (outcome.cancelled || !outcome.accessToken) {
      setGmailActionMsg(outcome.errorMessage || 'Gmail connection was not completed.');
      return;
    }
    setGmailConnected(true);
    await refreshBrief(viewDateKey, ['gmail', 'priorities']);
  }, [viewDateKey, refreshBrief]);

  const disconnectGmailCard = useCallback(async () => {
    clearGmailAccessToken();
    setGmailConnected(false);
    setGmailActionMsg(null);
    try {
      const res = await apiJson<{ morningBrief: MorningBrief | null }>(
        '/api/brief/disconnect-source',
        {
          method: 'POST',
          body: JSON.stringify({ dateKey: viewDateKey, source: 'gmail' }),
        }
      );
      if (res.morningBrief) setMorningBrief(res.morningBrief);
    } catch {
      // ignore local clear
    }
  }, [viewDateKey]);

  // Optional Sheets / Docs / Google Tasks extras (Settings)
  const connectWorkspaceExtras = useCallback(async () => {
    const outcome = await connectGoogleWorkspaceExtras();
    if (outcome.cancelled || !outcome.accessToken) {
      return outcome;
    }
    setWorkspaceExtrasConnected(true);
    await refreshBrief(viewDateKey, ['content', 'goals']);
    return outcome;
  }, [viewDateKey, refreshBrief]);

  const disconnectWorkspaceExtras = useCallback(() => {
    clearWorkspaceAccessToken();
    setWorkspaceExtrasConnected(false);
  }, []);

  // Auto-refresh on dashboard open for today if no brief exists yet
  useEffect(() => {
    if (!user || !profile || !viewDateKey) return;
    if (viewDateKey !== todayKey) return;
    if (morningBrief === null && autoRefreshedDateRef.current !== todayKey) {
      autoRefreshedDateRef.current = todayKey;
      void refreshBrief(todayKey, ['weather', 'priorities']);
    }
  }, [user, profile, viewDateKey, todayKey, morningBrief, refreshBrief]);

  useEffect(() => {
    if (!user || !profile) return;
    const interval = setInterval(() => {
      const { hhmm } = getLocalClockParts(profile.timezone || 'Asia/Jakarta');
      if (
        hhmm === profile.preferredRefreshTime &&
        autoRefreshedDateRef.current !== `${todayKey}@${hhmm}`
      ) {
        autoRefreshedDateRef.current = `${todayKey}@${hhmm}`;
        void refreshBrief(todayKey);
      }
    }, 30_000);
    return () => clearInterval(interval);
  }, [user, profile, todayKey, refreshBrief]);

  const syncStatus: SyncStatus = useMemo(() => {
    if (!isOnline) return 'offline';
    if (syncError) return 'error';
    if (pendingOps > 0) return 'saving';
    return 'synced';
  }, [isOnline, syncError, pendingOps]);

  return {
    user,
    authLoading,
    ownerInitialized,
    isManager,
    calendarConnected,
    gmailConnected,
    workspaceExtrasConnected,
    calendarActionMsg,
    gmailActionMsg,
    profile,
    tasks,
    routines,
    dailyLog,
    morningBrief,
    reminders,
    notes,
    focusTimer,
    garden,
    rewardHistory,
    todayKey,
    syncStatus,
    isRefreshingBrief,
    briefRefreshError,
    googleTaskLists,
    googleTasksSyncMsg,
    loginWithPassword,
    setupOwnerAccount,
    migrateGoogleAccount,
    changePassword,
    handleSignOut,
    updateSettings,
    toggleHiddenSection,
    addTask,
    updateTask,
    deleteTask,
    toggleTaskComplete,
    toggleRoutineComplete,
    addRoutineItem,
    updateRoutineItem,
    deleteRoutineItem,
    updateCheckIn,
    addReminder,
    toggleReminder,
    deleteReminder,
    addNote,
    updateNote,
    deleteNote,
    convertNoteToTask,
    updateFocusTimer,
    unlockGardenDecoration,
    toggleGardenDecoration,
    syncFromGoogleTasks,
    refreshBrief,
    connectCalendarCard,
    disconnectCalendarCard,
    connectGmailCard,
    disconnectGmailCard,
    connectWorkspaceExtras,
    disconnectWorkspaceExtras,
  };
}
