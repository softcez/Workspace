import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye } from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { BillingView } from './components/BillingView';
import { ClientOverviewSection } from './components/ClientOverviewSection';
import { ClientsView } from './components/ClientsView';
import { DeliverableReviewModal } from './components/DeliverableReviewModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FocusModeModal } from './components/FocusModeModal';
import { GardenView } from './components/GardenView';
import { Header } from './components/Header';
import { MeetingsView } from './components/MeetingsView';
import { MorningBriefSection } from './components/MorningBriefSection';
import { OnboardingView } from './components/OnboardingView';
import { PlannerColumn } from './components/PlannerColumn';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { TimeRemainingBar } from './components/TimeRemainingBar';
import { Wordmark } from './components/Wordmark';
import { WorkspaceItemsModal } from './components/WorkspaceItemsModal';
import { GARDEN_CATALOG } from './constants/garden';
import { useClientProjects } from './hooks/useClientProjects';
import { usePlannerSync } from './hooks/usePlannerSync';
import {
  AppNavTab,
  PlannerTask,
  ProjectDeliverable,
  ProjectTask,
  SuggestedPriorityItem,
  ThemeMode,
} from './types';
import { getDateKeyInTimezone, isTaskCompletedOnDate, isTaskScheduledForDate } from './utils/time';

function DashboardApp() {
  const [viewDateKey, setViewDateKey] = useState(() => getDateKeyInTimezone('Asia/Jakarta'));
  const [activeTab, setActiveTab] = useState<AppNavTab>('dashboard');
  const [previewAsClient, setPreviewAsClient] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [focusedReportId, setFocusedReportId] = useState<string | null>(null);
  const [reviewingDeliverableId, setReviewingDeliverableId] = useState<string | null>(null);
  const [workspaceItemsClientId, setWorkspaceItemsClientId] = useState<string | null>(null);
  const [focusOpen, setFocusOpen] = useState(false);
  const [pendingGoogleTaskToggle, setPendingGoogleTaskToggle] = useState<PlannerTask | null>(null);

  const handleInitDateKey = useCallback((todayKey: string) => {
    setViewDateKey(todayKey);
  }, []);

  const sync = usePlannerSync(viewDateKey, handleInitDateKey);

  const clientSync = useClientProjects({
    user: sync.user,
    profile: sync.profile,
    todayKey: sync.todayKey,
    viewDateKey,
    isManager: Boolean(sync.user && sync.isManager),
  });

  const isManagerView = sync.isManager && !previewAsClient;
  const workspaces = clientSync.workspaces;

  const activeWorkspace = useMemo(() => {
    if (selectedClientId) {
      const found = workspaces.find((w) => w.clientId === selectedClientId);
      if (found) return found;
    }
    return workspaces[0] ?? null;
  }, [workspaces, selectedClientId]);

  const resolvedClientId = activeWorkspace?.clientId ?? null;

  useEffect(() => {
    if (activeTab === 'clients' && !isManagerView) {
      setActiveTab('dashboard');
    }
  }, [activeTab, isManagerView]);

  // Scoped shared workspace records:
  // - Owner normal view: full owned workspace collections (onboarding uses selectedClientId internally)
  // - Owner "Preview as client" OR authenticated client: strict client visibility filtering for active workspace
  const scopedProjects = useMemo(() => {
    if (isManagerView) return clientSync.projects;
    return resolvedClientId
      ? clientSync.projects.filter((p) => p.clientId === resolvedClientId)
      : clientSync.projects;
  }, [isManagerView, resolvedClientId, clientSync.projects]);

  const scopedTasks = useMemo(() => {
    if (isManagerView) return clientSync.tasks;
    return clientSync.tasks.filter(
      (t) =>
        t.visibleToClient === true && (!resolvedClientId || t.clientId === resolvedClientId)
    );
  }, [isManagerView, resolvedClientId, clientSync.tasks]);

  const scopedDeliverables = useMemo(() => {
    if (isManagerView) return clientSync.deliverables;
    return clientSync.deliverables.filter(
      (d) =>
        d.visibleToClient === true &&
        d.status !== 'draft' &&
        (!resolvedClientId || d.clientId === resolvedClientId)
    );
  }, [isManagerView, resolvedClientId, clientSync.deliverables]);

  const scopedUpdates = useMemo(() => {
    if (isManagerView) return clientSync.updates;
    return clientSync.updates.filter(
      (u) =>
        u.visibleToClient === true &&
        u.kind !== 'internal_note' &&
        (!resolvedClientId || u.clientId === resolvedClientId)
    );
  }, [isManagerView, resolvedClientId, clientSync.updates]);

  const scopedMeetings = useMemo(() => {
    if (isManagerView) return clientSync.meetings;
    return clientSync.meetings.filter(
      (m) =>
        m.visibleToClient === true && (!resolvedClientId || m.clientId === resolvedClientId)
    );
  }, [isManagerView, resolvedClientId, clientSync.meetings]);

  const scopedReports = useMemo(() => {
    if (isManagerView) return clientSync.reports;
    return clientSync.reports.filter(
      (r) =>
        r.visibleToClient === true &&
        r.status === 'published' &&
        (!resolvedClientId || r.clientId === resolvedClientId)
    );
  }, [isManagerView, resolvedClientId, clientSync.reports]);

  const scopedOnboardingDocs = useMemo(() => {
    if (isManagerView) return clientSync.onboardingDocs;
    return clientSync.onboardingDocs.filter(
      (d) => d.published === true && (!resolvedClientId || d.clientId === resolvedClientId)
    );
  }, [isManagerView, resolvedClientId, clientSync.onboardingDocs]);

  const scopedInvoices = useMemo(() => {
    if (isManagerView) return clientSync.invoices;
    return clientSync.invoices.filter(
      (i) =>
        i.visibleToClient === true && (!resolvedClientId || i.clientId === resolvedClientId)
    );
  }, [isManagerView, resolvedClientId, clientSync.invoices]);

  // Dashboard Client Overview always shows client-visible workspace items for the active workspace
  const overviewDocs = useMemo(
    () =>
      clientSync.onboardingDocs.filter(
        (d) => d.published === true && (!resolvedClientId || d.clientId === resolvedClientId)
      ),
    [clientSync.onboardingDocs, resolvedClientId]
  );

  const overviewProjects = useMemo(
    () =>
      clientSync.projects.filter(
        (p) => !resolvedClientId || p.clientId === resolvedClientId
      ),
    [clientSync.projects, resolvedClientId]
  );

  const overviewTasks = useMemo(
    () =>
      clientSync.tasks.filter(
        (t) =>
          t.visibleToClient === true && (!resolvedClientId || t.clientId === resolvedClientId)
      ),
    [clientSync.tasks, resolvedClientId]
  );

  const overviewDeliverables = useMemo(
    () =>
      clientSync.deliverables.filter(
        (d) =>
          d.visibleToClient === true &&
          d.status !== 'draft' &&
          (!resolvedClientId || d.clientId === resolvedClientId)
      ),
    [clientSync.deliverables, resolvedClientId]
  );

  const overviewUpdates = useMemo(
    () =>
      clientSync.updates.filter(
        (u) =>
          u.visibleToClient === true &&
          u.kind !== 'internal_note' &&
          (!resolvedClientId || u.clientId === resolvedClientId)
      ),
    [clientSync.updates, resolvedClientId]
  );

  const overviewMeetings = useMemo(
    () =>
      clientSync.meetings.filter(
        (m) =>
          m.visibleToClient === true && (!resolvedClientId || m.clientId === resolvedClientId)
      ),
    [clientSync.meetings, resolvedClientId]
  );

  const overviewReports = useMemo(
    () =>
      clientSync.reports.filter(
        (r) =>
          r.visibleToClient === true &&
          r.status === 'published' &&
          (!resolvedClientId || r.clientId === resolvedClientId)
      ),
    [clientSync.reports, resolvedClientId]
  );

  const reviewingDeliverable = useMemo(
    () => scopedDeliverables.find((d) => d.id === reviewingDeliverableId) ?? null,
    [scopedDeliverables, reviewingDeliverableId]
  );

  const workspaceItemsClient = useMemo(
    () => clientSync.clients.find((c) => c.id === workspaceItemsClientId) ?? null,
    [clientSync.clients, workspaceItemsClientId]
  );

  // Sync theme (light | dark | system) on <html>; explicit light overrides device dark mode
  useEffect(() => {
    const rawTheme = sync.profile?.theme;
    const mode: ThemeMode =
      rawTheme === 'dark' || rawTheme === 'system' || rawTheme === 'light' ? rawTheme : 'light';
    const root = document.documentElement;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');

    const apply = () => {
      const shouldBeDark = mode === 'dark' || (mode === 'system' && mq.matches);
      root.classList.toggle('dark', shouldBeDark);
      root.style.colorScheme = shouldBeDark ? 'dark' : 'light';
      root.dataset.theme = shouldBeDark ? 'dark' : 'light';
    };
    apply();

    if (mode === 'system') {
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [sync.profile?.theme]);

  if (sync.authLoading) {
    return (
      <div className="min-h-screen bg-[#F7F6F2] dark:bg-[#15181C] flex items-center justify-center p-6">
        <div className="text-center space-y-2 rounded-2xl bg-[#FFFFFF] dark:bg-[#1D2127] border border-[#E1E4E7] dark:border-[#2D333C] px-8 py-6 shadow-[0_2px_10px_rgba(35,39,45,0.05)] dark:shadow-none">
          <Wordmark />
          <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8]">Loading your workspace...</p>
        </div>
      </div>
    );
  }

  if (!sync.user) {
    return (
      <AuthScreen
        ownerInitialized={sync.ownerInitialized}
        onLogin={sync.loginWithPassword}
        onOwnerSetup={sync.setupOwnerAccount}
        onMigrateGoogle={sync.migrateGoogleAccount}
      />
    );
  }

  if (!sync.profile) {
    return (
      <div className="min-h-screen bg-[#F7F6F2] dark:bg-[#15181C] flex items-center justify-center p-6">
        <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#1D2127] border border-[#E1E4E7] dark:border-[#2D333C] px-6 py-4 shadow-[0_2px_10px_rgba(35,39,45,0.05)] dark:shadow-none">
          <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8]">
            Setting up your workspace...
          </p>
        </div>
      </div>
    );
  }

  const profile = sync.profile;
  const plannerProjectTasks = isManagerView ? clientSync.tasks : [];

  const visibleTodayTasks = sync.tasks.filter((t) =>
    isTaskScheduledForDate(t, viewDateKey, sync.todayKey)
  );
  const pinnedProjectTasksToday = plannerProjectTasks.filter((pt) => {
    if (!pt.showInPlanner && !pt.isTop3) return false;
    if (pt.completed) return pt.completedDate === viewDateKey;
    if (!pt.dueDate) return viewDateKey === sync.todayKey || pt.isTop3;
    if (viewDateKey === sync.todayKey) return pt.dueDate <= sync.todayKey || pt.isTop3;
    return pt.dueDate === viewDateKey || (pt.isTop3 && pt.top3Date === viewDateKey);
  });

  const doneTodayCount =
    visibleTodayTasks.filter((t) => isTaskCompletedOnDate(t, sync.dailyLog)).length +
    pinnedProjectTasksToday.filter((pt) => pt.completed).length;
  const totalTodayCount = visibleTodayTasks.length + pinnedProjectTasksToday.length;

  const top3CombinedCount = Math.min(
    3,
    sync.tasks.filter((t) => t.isTop3 && (!t.top3Date || t.top3Date === viewDateKey)).length +
      plannerProjectTasks.filter(
        (pt) => pt.isTop3 && (!pt.top3Date || pt.top3Date === viewDateKey)
      ).length
  );

  const handlePromoteSuggestionToTop3 = async (item: SuggestedPriorityItem) => {
    const existing = sync.tasks.find(
      (t) => t.id === item.id || t.title.toLowerCase() === item.title.toLowerCase()
    );
    if (top3CombinedCount >= 3) return;

    if (existing) {
      await sync.updateTask(existing.id, {
        isTop3: true,
        top3Order: top3CombinedCount + 1,
        top3Date: viewDateKey,
        priority: item.priority,
      });
    } else {
      await sync.addTask({
        title: item.title,
        priority: item.priority,
        dueDate: viewDateKey,
        isTop3: true,
        notes: item.reason ? `${item.source}: ${item.reason}` : item.source,
      });
    }
  };

  const handlePromoteProjectTaskToTop3 = async (pt: ProjectTask) => {
    if (!isManagerView || pt.isTop3 || top3CombinedCount >= 3) return;
    await clientSync.updateProjectTask(pt.id, {
      showInPlanner: true,
      isTop3: true,
      top3Order: top3CombinedCount + 1,
      top3Date: viewDateKey,
    });
  };

  const handleRequestToggleTask = (task: PlannerTask) => {
    if (task.externalSource === 'google_tasks' && task.externalTaskId && sync.workspaceExtrasConnected) {
      setPendingGoogleTaskToggle(task);
      return;
    }
    void sync.toggleTaskComplete(task, false);
  };

  const handleStartFocusTask = async (task: { id: string; title: string }) => {
    const dur = (profile.focusMinutes || 25) * 60;
    await sync.updateFocusTimer({
      taskId: task.id,
      taskTitle: task.title,
      mode: 'focus',
      status: 'idle',
      durationSeconds: dur,
      pausedRemainingSeconds: dur,
      targetEndAtMs: 0,
    });
    setFocusOpen(true);
  };

  const openDeliverableModal = (deliverable: ProjectDeliverable) => {
    setReviewingDeliverableId(deliverable.id);
  };

  const openWorkspaceItemsForClient = (clientId?: string | null) => {
    const targetId = clientId || resolvedClientId || clientSync.clients[0]?.id || null;
    if (targetId) {
      setWorkspaceItemsClientId(targetId);
    } else {
      setActiveTab('clients');
    }
  };

  const openReportById = (reportId: string) => {
    setFocusedReportId(reportId);
    setActiveTab('reports');
  };

  const activeDecorations = GARDEN_CATALOG.filter((item) =>
    (sync.garden?.activeDecorations ?? []).includes(item.id)
  );

  const briefMeetingsToday = scopedMeetings.filter((m) => m.dateKey === viewDateKey);

  return (
    <div className="min-h-screen bg-[#F7F6F2] dark:bg-[#15181C] text-[#23272D] dark:text-[#ECEFF2] flex flex-col">
      <Header
        profile={profile}
        viewDateKey={viewDateKey}
        todayKey={sync.todayKey}
        dailyNote={sync.morningBrief?.dailyNote}
        syncStatus={sync.syncStatus}
        garden={sync.garden}
        activeTab={activeTab}
        isManager={sync.isManager}
        previewAsClient={previewAsClient}
        workspaces={workspaces}
        selectedClientId={resolvedClientId}
        onSelectClientId={setSelectedClientId}
        onTogglePreviewAsClient={() => setPreviewAsClient((v) => !v)}
        onChangeTab={(tab) => {
          setFocusedReportId(null);
          setActiveTab(tab);
        }}
        onChangeDate={setViewDateKey}
        onToggleTheme={(nextTheme) => void sync.updateSettings({ theme: nextTheme })}
        onOpenFocusMode={() => setFocusOpen(true)}
      />

      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {sync.isManager && previewAsClient && (
          <div className="rounded-2xl border border-[#30465A]/30 bg-[#EEF2F5] dark:bg-[#252A32] px-4 py-3 flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="flex items-center gap-2 text-xs text-[#23272D] dark:text-[#ECEFF2]">
              <Eye className="w-4 h-4 text-[#30465A] dark:text-[#9DB6CE] shrink-0" />
              <span>
                <strong>Previewing as client ({activeWorkspace?.name || 'All'}):</strong> Upload,
                edit, internal drafts, and manager controls are hidden — mirroring actual client
                visibility.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPreviewAsClient(false)}
              className="px-3 py-1.5 rounded-xl bg-[#30465A] dark:bg-[#496987] text-white text-xs font-medium hover:bg-[#253747] shrink-0"
            >
              Exit preview
            </button>
          </div>
        )}

        {activeTab === 'settings' && (
          <SettingsView
            user={sync.user}
            profile={profile}
            calendarConnected={sync.calendarConnected}
            gmailConnected={sync.gmailConnected}
            workspaceExtrasConnected={sync.workspaceExtrasConnected}
            calendarActionMsg={sync.calendarActionMsg}
            gmailActionMsg={sync.gmailActionMsg}
            googleTaskLists={sync.googleTaskLists}
            googleTasksSyncMsg={sync.googleTasksSyncMsg}
            onUpdateSettings={sync.updateSettings}
            onToggleHiddenSection={sync.toggleHiddenSection}
            onConnectCalendar={sync.connectCalendarCard}
            onDisconnectCalendar={sync.disconnectCalendarCard}
            onConnectGmail={sync.connectGmailCard}
            onDisconnectGmail={sync.disconnectGmailCard}
            onConnectWorkspaceExtras={sync.connectWorkspaceExtras}
            onDisconnectWorkspaceExtras={sync.disconnectWorkspaceExtras}
            onChangePassword={sync.changePassword}
            onSyncGoogleTasks={sync.syncFromGoogleTasks}
            onSignOut={sync.handleSignOut}
            onClose={() => setActiveTab('dashboard')}
          />
        )}

        {activeTab === 'garden' && (
          <GardenView
            profile={profile}
            garden={sync.garden}
            history={sync.rewardHistory}
            onUnlock={sync.unlockGardenDecoration}
            onToggleActive={sync.toggleGardenDecoration}
            onToggleBackdrop={() =>
              sync.updateSettings({ showGardenBackdrop: !profile.showGardenBackdrop })
            }
            onBack={() => setActiveTab('dashboard')}
          />
        )}

        {activeTab === 'clients' && isManagerView && (
          <ClientsView
            clients={clientSync.clients}
            projects={clientSync.projects}
            clientUsers={clientSync.clientUsers}
            onCreateClient={clientSync.createClient}
            onUpdateClient={clientSync.updateClient}
            onDeleteClient={clientSync.deleteClient}
            onCreateClientLogin={clientSync.createClientLogin}
            onResetClientUserPassword={clientSync.resetClientUserPassword}
            onSetClientUserActive={clientSync.setClientUserActive}
            onOpenWorkspaceItems={(clientId) => openWorkspaceItemsForClient(clientId)}
          />
        )}

        {activeTab === 'onboarding' && (
          <OnboardingView
            isManagerView={isManagerView}
            workspace={activeWorkspace}
            workspaces={workspaces}
            selectedClientId={resolvedClientId}
            onSelectClientId={setSelectedClientId}
            docs={scopedOnboardingDocs}
            fetchPdfBytes={clientSync.fetchAuthorizedPdfBytes}
            onUploadPdf={clientSync.uploadOnboardingPdf}
            onReplacePdf={clientSync.replaceOnboardingPdf}
            onUpdateDoc={clientSync.updateOnboardingDoc}
            onPublishDoc={clientSync.publishOnboardingDoc}
            onReorderDocs={clientSync.reorderOnboardingDocs}
            onDeleteDoc={clientSync.deleteOnboardingDoc}
            onUpdateWorkspace={(clientId, updates) => clientSync.updateClient(clientId, updates)}
            onPublishIntro={clientSync.publishOnboardingIntro}
          />
        )}

        {activeTab === 'meetings' && (
          <MeetingsView
            isManagerView={isManagerView}
            projects={scopedProjects}
            meetings={scopedMeetings}
            todayKey={sync.todayKey}
            onCreateMeeting={clientSync.createProjectMeeting}
            onUpdateMeeting={clientSync.updateProjectMeeting}
            onDeleteMeeting={clientSync.deleteProjectMeeting}
          />
        )}

        {activeTab === 'reports' && (
          <ReportsView
            isManagerView={isManagerView}
            projects={scopedProjects}
            tasks={scopedTasks}
            deliverables={scopedDeliverables}
            updates={scopedUpdates}
            meetings={scopedMeetings}
            reports={scopedReports}
            todayKey={sync.todayKey}
            focusedReportId={focusedReportId}
            onSaveReport={clientSync.saveProjectReport}
            onTogglePublish={clientSync.toggleReportPublish}
            onDeleteReport={clientSync.deleteProjectReport}
          />
        )}

        {activeTab === 'billing' && (
          <BillingView
            isManagerView={isManagerView}
            workspace={activeWorkspace}
            invoices={scopedInvoices}
            todayKey={sync.todayKey}
            fetchPdfBytes={clientSync.fetchAuthorizedPdfBytes}
            onCreateInvoice={clientSync.createClientInvoice}
            onUpdateInvoice={clientSync.updateClientInvoice}
            onDeleteInvoice={clientSync.deleteClientInvoice}
          />
        )}

        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            <TimeRemainingBar
              profile={profile}
              doneTodayCount={doneTodayCount}
              totalTodayCount={totalTodayCount}
              onChangeHours={() => setActiveTab('settings')}
            />

            <MorningBriefSection
              profile={profile}
              brief={sync.morningBrief}
              viewDateKey={viewDateKey}
              isManagerView={isManagerView}
              calendarConnected={sync.calendarConnected}
              gmailConnected={sync.gmailConnected}
              workspaceExtrasConnected={sync.workspaceExtrasConnected}
              calendarActionMsg={sync.calendarActionMsg}
              gmailActionMsg={sync.gmailActionMsg}
              isRefreshing={sync.isRefreshingBrief}
              refreshError={sync.briefRefreshError}
              tasks={sync.tasks}
              projectTasks={plannerProjectTasks}
              clientMeetings={briefMeetingsToday}
              clientBrief={isManagerView ? clientSync.clientBriefSummary : undefined}
              onRefreshBrief={() => void sync.refreshBrief(viewDateKey)}
              onConnectCalendar={() => void sync.connectCalendarCard()}
              onDisconnectCalendar={() => void sync.disconnectCalendarCard()}
              onConnectGmail={() => void sync.connectGmailCard()}
              onDisconnectGmail={() => void sync.disconnectGmailCard()}
              onConnectWorkspaceExtras={() => void sync.connectWorkspaceExtras()}
              onOpenSettings={() => setActiveTab('settings')}
              onPromoteSuggestionToTop3={(item) => void handlePromoteSuggestionToTop3(item)}
              onPromoteProjectTaskToTop3={(pt) => void handlePromoteProjectTaskToTop3(pt)}
              onOpenDeliverable={openDeliverableModal}
              onOpenMeetings={() => setActiveTab('meetings')}
              onOpenWorkspaceItems={(clientId) => openWorkspaceItemsForClient(clientId)}
              onSaveMonthlyGoals={(goals, title) =>
                sync.updateSettings({
                  monthlyGoals: goals,
                  ...(title !== undefined ? { monthlyGoalsTitle: title } : {}),
                })
              }
            />

            <ClientOverviewSection
              workspace={activeWorkspace}
              onboardingDocs={overviewDocs}
              projects={overviewProjects}
              tasks={overviewTasks}
              deliverables={overviewDeliverables}
              updates={overviewUpdates}
              meetings={overviewMeetings}
              reports={overviewReports}
              todayKey={sync.todayKey}
              isManagerView={isManagerView}
              onOpenOnboarding={() => setActiveTab('onboarding')}
              onToggleClientTask={clientSync.toggleProjectTaskComplete}
              onOpenDeliverable={openDeliverableModal}
              onOpenMeetings={() => setActiveTab('meetings')}
              onOpenReport={openReportById}
              onOpenWorkspaceItems={() => openWorkspaceItemsForClient(resolvedClientId)}
              onOpenClients={() => setActiveTab('clients')}
            />

            <PlannerColumn
              profile={profile}
              viewDateKey={viewDateKey}
              todayKey={sync.todayKey}
              tasks={sync.tasks}
              plannerProjectTasks={plannerProjectTasks}
              routines={sync.routines}
              dailyLog={sync.dailyLog}
              reminders={sync.reminders}
              notes={sync.notes}
              onAddTask={sync.addTask}
              onUpdateTask={sync.updateTask}
              onDeleteTask={sync.deleteTask}
              onRequestToggleTask={handleRequestToggleTask}
              onToggleRoutine={sync.toggleRoutineComplete}
              onAddRoutine={sync.addRoutineItem}
              onUpdateRoutine={sync.updateRoutineItem}
              onDeleteRoutine={sync.deleteRoutineItem}
              onUpdateCheckIn={sync.updateCheckIn}
              onAddReminder={sync.addReminder}
              onToggleReminder={sync.toggleReminder}
              onDeleteReminder={sync.deleteReminder}
              onAddNote={sync.addNote}
              onUpdateNote={sync.updateNote}
              onDeleteNote={sync.deleteNote}
              onConvertNoteToTask={sync.convertNoteToTask}
              onStartFocusTask={(t) => void handleStartFocusTask(t)}
              onToggleProjectTask={clientSync.toggleProjectTaskComplete}
              onUpdateProjectTask={clientSync.updateProjectTask}
              onOpenProject={(projectId) => {
                const found = clientSync.projects.find((p) => p.id === projectId);
                openWorkspaceItemsForClient(found?.clientId || resolvedClientId);
              }}
              onStartFocusProjectTask={(pt) => void handleStartFocusTask(pt)}
            />
          </div>
        )}
      </main>

      {/* Optional Garden Bed Strip */}
      {profile.showGardenBackdrop &&
        !profile.hiddenSections?.includes('garden') &&
        activeDecorations.length > 0 && (
          <footer className="border-t border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#15181C] py-3 px-6 no-print">
            <div className="max-w-[1280px] mx-auto flex items-center justify-center gap-4 text-lg opacity-85">
              {activeDecorations.map((d) => (
                <span key={d.id} title={d.name}>
                  {d.emoji}
                </span>
              ))}
            </div>
          </footer>
        )}

      <FocusModeModal
        open={focusOpen}
        timer={sync.focusTimer}
        profile={profile}
        tasks={sync.tasks}
        projectTasks={plannerProjectTasks}
        onClose={() => setFocusOpen(false)}
        onUpdateTimer={sync.updateFocusTimer}
      />

      <DeliverableReviewModal
        deliverable={reviewingDeliverable}
        isPreviewMode={previewAsClient}
        onClose={() => setReviewingDeliverableId(null)}
        onRespondDeliverable={clientSync.respondToDeliverable}
      />

      {isManagerView && (
        <WorkspaceItemsModal
          open={Boolean(workspaceItemsClientId)}
          clientId={workspaceItemsClientId}
          clientName={workspaceItemsClient?.name || activeWorkspace?.name || 'Client'}
          projects={clientSync.projects.filter((p) => p.clientId === workspaceItemsClientId)}
          tasks={clientSync.tasks.filter((t) => t.clientId === workspaceItemsClientId)}
          deliverables={clientSync.deliverables.filter((d) => d.clientId === workspaceItemsClientId)}
          updates={clientSync.updates.filter((u) => u.clientId === workspaceItemsClientId)}
          onClose={() => setWorkspaceItemsClientId(null)}
          onCreateProject={clientSync.createProject}
          onDeleteProject={clientSync.deleteProject}
          onCreateTask={clientSync.createProjectTask}
          onToggleTaskComplete={clientSync.toggleProjectTaskComplete}
          onDeleteTask={clientSync.deleteProjectTask}
          onCreateDeliverable={clientSync.createDeliverable}
          onAddDeliverableVersion={clientSync.addDeliverableVersion}
          onUpdateDeliverableMeta={clientSync.updateDeliverableMeta}
          onDeleteDeliverable={clientSync.deleteDeliverable}
          onCreateUpdate={clientSync.createProjectUpdate}
          onUpdateUpdate={clientSync.updateProjectUpdate}
          onDeleteUpdate={clientSync.deleteProjectUpdate}
        />
      )}

      {/* Explicit Confirmation Dialog for Writing Back to Google Tasks */}
      {pendingGoogleTaskToggle && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Google Tasks update"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] p-6 shadow-[0_8px_30px_rgba(35,39,45,0.12)] space-y-4">
            <h3 className="text-lg font-semibold tracking-tight text-[#23272D] dark:text-[#ECEFF2]">
              Update Google Tasks?
            </h3>
            <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8] leading-relaxed">
              &ldquo;{pendingGoogleTaskToggle.title}&rdquo; is linked to Google Tasks. Choose
              whether to mark it {pendingGoogleTaskToggle.completed ? 'incomplete' : 'completed'} in
              Google Tasks too, or save only in this dashboard.
            </p>
            <div className="flex flex-col sm:flex-row justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingGoogleTaskToggle(null)}
                className="px-3.5 py-2 rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8] hover:text-[#23272D] dark:hover:text-[#ECEFF2] hover:border-[#30465A] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const t = pendingGoogleTaskToggle;
                  setPendingGoogleTaskToggle(null);
                  void sync.toggleTaskComplete(t, false);
                }}
                className="px-3.5 py-2 rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#EEF2F5] dark:bg-[#252A32] text-[#23272D] dark:text-[#ECEFF2] hover:border-[#30465A] text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
              >
                Save in dashboard only
              </button>
              <button
                type="button"
                onClick={() => {
                  const t = pendingGoogleTaskToggle;
                  setPendingGoogleTaskToggle(null);
                  void sync.toggleTaskComplete(t, true);
                }}
                className="px-3.5 py-2 rounded-xl bg-[#30465A] text-white border border-[#30465A] hover:bg-[#253747] dark:bg-[#496987] dark:border-[#496987] text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
              >
                Save &amp; update Google Tasks
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DashboardApp />
    </ErrorBoundary>
  );
}
