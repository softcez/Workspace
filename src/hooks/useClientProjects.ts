import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch, apiJson } from '../api/client';
import {
  AuthUserSession,
  ClientAccountSummary,
  ClientInvoice,
  ClientProject,
  ClientRecord,
  ClientWorkspace,
  DeliverableStatus,
  InvoiceStatus,
  OnboardingDocType,
  OnboardingDocument,
  PriorityLevel,
  ProjectDeliverable,
  ProjectMeeting,
  ProjectReport,
  ProjectStatus,
  ProjectTask,
  ProjectTaskStatus,
  ProjectUpdate,
  ProjectUpdateKind,
  UserProfile,
} from '../types';
import { isSafeHttpUrl } from '../utils/url';

const MAX_PDF_BYTES = 25 * 1024 * 1024;

interface UseClientProjectsOptions {
  user: AuthUserSession | null;
  profile: UserProfile | null;
  todayKey: string;
  viewDateKey: string;
  isManager: boolean;
}

export function useClientProjects({
  user,
  todayKey,
  viewDateKey,
  isManager,
}: UseClientProjectsOptions) {
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [workspaces, setWorkspaces] = useState<ClientWorkspace[]>([]);
  const [clientUsers, setClientUsers] = useState<ClientAccountSummary[]>([]);
  const [onboardingDocs, setOnboardingDocs] = useState<OnboardingDocument[]>([]);
  const [invoices, setInvoices] = useState<ClientInvoice[]>([]);
  const [projects, setProjects] = useState<ClientProject[]>([]);
  const [tasks, setTasks] = useState<ProjectTask[]>([]);
  const [deliverables, setDeliverables] = useState<ProjectDeliverable[]>([]);
  const [updates, setUpdates] = useState<ProjectUpdate[]>([]);
  const [meetings, setMeetings] = useState<ProjectMeeting[]>([]);
  const [reports, setReports] = useState<ProjectReport[]>([]);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);

  const reloadWorkspaceState = useCallback(async () => {
    if (!user) {
      setClients([]);
      setWorkspaces([]);
      setClientUsers([]);
      setOnboardingDocs([]);
      setInvoices([]);
      setProjects([]);
      setTasks([]);
      setDeliverables([]);
      setUpdates([]);
      setMeetings([]);
      setReports([]);
      return;
    }
    setWorkspaceLoading(true);
    try {
      const wsPromise = apiJson<{
        clients: ClientRecord[];
        workspaces: ClientWorkspace[];
        onboardingDocs: OnboardingDocument[];
        invoices: ClientInvoice[];
        projects: ClientProject[];
        tasks: ProjectTask[];
        deliverables: ProjectDeliverable[];
        updates: ProjectUpdate[];
        meetings: ProjectMeeting[];
        reports: ProjectReport[];
      }>('/api/workspace/state');

      const usersPromise = isManager
        ? apiJson<{ users: ClientAccountSummary[] }>('/api/admin/client-users').catch(() => ({
            users: [] as ClientAccountSummary[],
          }))
        : Promise.resolve({ users: [] as ClientAccountSummary[] });

      const [wsData, usersData] = await Promise.all([wsPromise, usersPromise]);
      setClients(wsData.clients ?? []);
      setWorkspaces(wsData.workspaces ?? []);
      setOnboardingDocs(wsData.onboardingDocs ?? []);
      setInvoices(wsData.invoices ?? []);
      setProjects(wsData.projects ?? []);
      setTasks(wsData.tasks ?? []);
      setDeliverables(wsData.deliverables ?? []);
      setUpdates(wsData.updates ?? []);
      setMeetings(wsData.meetings ?? []);
      setReports(wsData.reports ?? []);
      setClientUsers(usersData.users ?? []);
    } finally {
      setWorkspaceLoading(false);
    }
  }, [user, isManager]);

  useEffect(() => {
    void reloadWorkspaceState();
  }, [reloadWorkspaceState]);

  // Owner Client User Lifecycle
  const createClientLogin = useCallback(
    async (input: {
      clientId: string;
      username: string;
      password: string;
      displayName?: string;
    }) => {
      const res = await apiJson<{ user: ClientAccountSummary }>('/api/admin/client-users', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      await reloadWorkspaceState();
      return res.user;
    },
    [reloadWorkspaceState]
  );

  const resetClientUserPassword = useCallback(
    async (userId: string, password: string) => {
      await apiJson(`/api/admin/users/${encodeURIComponent(userId)}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ password }),
      });
      await reloadWorkspaceState();
    },
    [reloadWorkspaceState]
  );

  const setClientUserActive = useCallback(
    async (userId: string, active: boolean) => {
      await apiJson(`/api/admin/users/${encodeURIComponent(userId)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ active }),
      });
      await reloadWorkspaceState();
    },
    [reloadWorkspaceState]
  );

  // Client & Workspace CRUD
  const createClient = useCallback(
    async (input: {
      name: string;
      company?: string;
      contactName?: string;
      contactEmail?: string;
      notes?: string;
      onboardingIntro?: string;
      onboardingActive?: boolean;
      contentHubUrl?: string;
      billingEnabled?: boolean;
      paymentLink?: string;
    }): Promise<string | null> => {
      const res = await apiJson<{ client: ClientRecord }>('/api/clients', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      await reloadWorkspaceState();
      return res.client.id;
    },
    [reloadWorkspaceState]
  );

  const updateClient = useCallback(
    async (
      clientId: string,
      updates: Partial<
        Pick<
          ClientRecord,
          | 'name'
          | 'company'
          | 'contactName'
          | 'contactEmail'
          | 'notes'
          | 'status'
          | 'onboardingIntro'
          | 'onboardingActive'
          | 'contentHubUrl'
          | 'billingEnabled'
          | 'paymentLink'
        >
      > & { onboardingIntroDraft?: string; onboardingIntroHasDraft?: boolean }
    ) => {
      await apiJson(`/api/clients/${encodeURIComponent(clientId)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      await reloadWorkspaceState();
    },
    [reloadWorkspaceState]
  );

  const publishOnboardingIntro = useCallback(
    async (clientId: string) => {
      await apiJson(`/api/clients/${encodeURIComponent(clientId)}/onboarding-intro/publish`, {
        method: 'POST',
      });
      await reloadWorkspaceState();
    },
    [reloadWorkspaceState]
  );

  const deleteClient = useCallback(
    async (clientId: string) => {
      await apiJson(`/api/clients/${encodeURIComponent(clientId)}`, {
        method: 'DELETE',
      });
      await reloadWorkspaceState();
    },
    [reloadWorkspaceState]
  );

  // Projects CRUD
  const createProject = useCallback(
    async (input: {
      clientId: string;
      name: string;
      description?: string;
      status?: ProjectStatus;
      deadline?: string;
    }): Promise<string | null> => {
      const res = await apiJson<{ project: ClientProject }>('/api/projects', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      await reloadWorkspaceState();
      return res.project.id;
    },
    [reloadWorkspaceState]
  );

  const updateProject = useCallback(
    async (
      projectId: string,
      updates: {
        name?: string;
        description?: string;
        status?: ProjectStatus;
        deadline?: string;
      }
    ) => {
      await apiJson(`/api/projects/${encodeURIComponent(projectId)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      await reloadWorkspaceState();
    },
    [reloadWorkspaceState]
  );

  const deleteProject = useCallback(
    async (projectId: string) => {
      await apiJson(`/api/projects/${encodeURIComponent(projectId)}`, {
        method: 'DELETE',
      });
      await reloadWorkspaceState();
    },
    [reloadWorkspaceState]
  );

  // Project Tasks
  const createProjectTask = useCallback(
    async (input: {
      projectId: string;
      title: string;
      status?: ProjectTaskStatus;
      priority?: PriorityLevel;
      assignee?: string;
      dueDate?: string;
      estimatedMinutes?: number;
      assignedToClient?: boolean;
      visibleToClient?: boolean;
      showInPlanner?: boolean;
    }): Promise<string | null> => {
      const res = await apiJson<{ task: ProjectTask }>('/api/project-tasks', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      await reloadWorkspaceState();
      return res.task.id;
    },
    [reloadWorkspaceState]
  );

  const updateProjectTask = useCallback(
    async (taskId: string, updates: Partial<ProjectTask>) => {
      await apiJson(`/api/project-tasks/${encodeURIComponent(taskId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ ...updates, rewardDateKey: viewDateKey || todayKey }),
      });
      await reloadWorkspaceState();
    },
    [viewDateKey, todayKey, reloadWorkspaceState]
  );

  const toggleProjectTaskComplete = useCallback(
    async (task: ProjectTask) => {
      await apiJson(`/api/project-tasks/${encodeURIComponent(task.id)}/toggle`, {
        method: 'POST',
        body: JSON.stringify({ dateKey: viewDateKey || todayKey }),
      });
      await reloadWorkspaceState();
    },
    [viewDateKey, todayKey, reloadWorkspaceState]
  );

  const deleteProjectTask = useCallback(
    async (taskId: string) => {
      await apiJson(`/api/project-tasks/${encodeURIComponent(taskId)}`, {
        method: 'DELETE',
      });
      await reloadWorkspaceState();
    },
    [reloadWorkspaceState]
  );

  // Deliverables
  const createDeliverable = useCallback(
    async (input: {
      projectId: string;
      title: string;
      description?: string;
      url?: string;
      fileLabel?: string;
      sendForReviewNow?: boolean;
    }): Promise<string | null> => {
      if (input.url && input.url.trim() && !isSafeHttpUrl(input.url)) {
        throw new Error('Deliverable links must start with https:// or http://');
      }
      const res = await apiJson<{ deliverable: ProjectDeliverable }>('/api/deliverables', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      await reloadWorkspaceState();
      return res.deliverable.id;
    },
    [reloadWorkspaceState]
  );

  const updateDeliverableMeta = useCallback(
    async (
      deliverableId: string,
      updates: {
        title?: string;
        description?: string;
        url?: string;
        fileLabel?: string;
        status?: DeliverableStatus;
        visibleToClient?: boolean;
      }
    ) => {
      await apiJson(`/api/deliverables/${encodeURIComponent(deliverableId)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      await reloadWorkspaceState();
    },
    [reloadWorkspaceState]
  );

  const addDeliverableVersion = useCallback(
    async (
      deliverableId: string,
      input: { url: string; fileLabel: string; note: string; sendForReview?: boolean }
    ) => {
      await apiJson(`/api/deliverables/${encodeURIComponent(deliverableId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ newVersion: input }),
      });
      await reloadWorkspaceState();
    },
    [reloadWorkspaceState]
  );

  const respondToDeliverable = useCallback(
    async (
      deliverable: ProjectDeliverable,
      decision: 'approved' | 'changes_requested' | 'comment',
      comment: string
    ) => {
      await apiJson(`/api/deliverables/${encodeURIComponent(deliverable.id)}/respond`, {
        method: 'POST',
        body: JSON.stringify({ decision, comment }),
      });
      await reloadWorkspaceState();
    },
    [reloadWorkspaceState]
  );

  const deleteDeliverable = useCallback(
    async (deliverableId: string) => {
      await apiJson(`/api/deliverables/${encodeURIComponent(deliverableId)}`, {
        method: 'DELETE',
      });
      await reloadWorkspaceState();
    },
    [reloadWorkspaceState]
  );

  // Updates & Milestones
  const createProjectUpdate = useCallback(
    async (input: {
      projectId: string;
      kind: ProjectUpdateKind;
      title: string;
      body?: string;
      dueDate?: string;
      visibleToClient?: boolean;
    }) => {
      await apiJson('/api/updates', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      await reloadWorkspaceState();
    },
    [reloadWorkspaceState]
  );

  const updateProjectUpdate = useCallback(
    async (updateId: string, updates: Partial<ProjectUpdate>) => {
      await apiJson(`/api/updates/${encodeURIComponent(updateId)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      await reloadWorkspaceState();
    },
    [reloadWorkspaceState]
  );

  const deleteProjectUpdate = useCallback(
    async (updateId: string) => {
      await apiJson(`/api/updates/${encodeURIComponent(updateId)}`, { method: 'DELETE' });
      await reloadWorkspaceState();
    },
    [reloadWorkspaceState]
  );

  // Meetings
  const createProjectMeeting = useCallback(
    async (input: {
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
      externalEventId?: string;
    }): Promise<string | null> => {
      const res = await apiJson<{ meeting?: ProjectMeeting }>('/api/meetings', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      await reloadWorkspaceState();
      return res.meeting?.id ?? null;
    },
    [reloadWorkspaceState]
  );

  const updateProjectMeeting = useCallback(
    async (meetingId: string, updates: Partial<ProjectMeeting>) => {
      await apiJson(`/api/meetings/${encodeURIComponent(meetingId)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      await reloadWorkspaceState();
    },
    [reloadWorkspaceState]
  );

  const deleteProjectMeeting = useCallback(
    async (meetingId: string) => {
      await apiJson(`/api/meetings/${encodeURIComponent(meetingId)}`, { method: 'DELETE' });
      await reloadWorkspaceState();
    },
    [reloadWorkspaceState]
  );

  // Reports
  const saveProjectReport = useCallback(
    async (input: {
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
    }): Promise<string | null> => {
      const res = await apiJson<{ report: ProjectReport }>('/api/reports', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      await reloadWorkspaceState();
      return res.report.id;
    },
    [reloadWorkspaceState]
  );

  const toggleReportPublish = useCallback(
    async (report: ProjectReport, publish: boolean) => {
      await saveProjectReport({
        reportId: report.id,
        projectId: report.projectId,
        title: report.title,
        dateFrom: report.dateFrom,
        dateTo: report.dateTo,
        completedWork: report.completedWork,
        currentTasksAndBlockers: report.currentTasksAndBlockers,
        deliverableSummary: report.deliverableSummary,
        upcomingMilestones: report.upcomingMilestones,
        nextSteps: report.nextSteps,
        aiSummary: report.aiSummary,
        publish,
      });
    },
    [saveProjectReport]
  );

  const deleteProjectReport = useCallback(
    async (reportId: string) => {
      await apiJson(`/api/reports/${encodeURIComponent(reportId)}`, { method: 'DELETE' });
      await reloadWorkspaceState();
    },
    [reloadWorkspaceState]
  );

  // Onboarding Documents & PDF Draft/Publish Flow
  const uploadOnboardingPdf = useCallback(
    async (input: {
      clientId: string;
      title: string;
      docType: OnboardingDocType;
      file: File;
      publishNow?: boolean;
    }): Promise<string | null> => {
      const file = input.file;
      if (file.size <= 0 || file.size > MAX_PDF_BYTES) {
        throw new Error('PDF file must be between 1 byte and 25 MB.');
      }
      if (file.type && file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
        throw new Error('Only PDF files are supported.');
      }

      const created = await apiJson<{ doc: OnboardingDocument }>('/api/onboarding/docs', {
        method: 'POST',
        body: JSON.stringify({
          clientId: input.clientId,
          title: input.title.trim() || file.name.replace(/\.pdf$/i, ''),
          docType: input.docType,
          fileName: file.name,
          fileSize: file.size,
        }),
      });
      const docId = created.doc.id;

      try {
        const bytes = await file.arrayBuffer();
        const uploadRes = await apiFetch(
          `/api/onboarding/pdfs/${encodeURIComponent(docId)}/upload?fileName=${encodeURIComponent(file.name)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/pdf' },
            body: bytes,
          }
        );
        if (!uploadRes.ok) {
          const errJson = (await uploadRes.json().catch(() => ({}))) as { error?: string };
          throw new Error(errJson.error || `PDF upload failed (${uploadRes.status})`);
        }
        if (input.publishNow) {
          await apiJson(`/api/onboarding/docs/${encodeURIComponent(docId)}/publish`, {
            method: 'POST',
          });
        }
        await reloadWorkspaceState();
        return docId;
      } catch (err) {
        await apiFetch(`/api/onboarding/docs/${encodeURIComponent(docId)}`, {
          method: 'DELETE',
        }).catch(() => {});
        throw err;
      }
    },
    [reloadWorkspaceState]
  );

  const replaceOnboardingPdf = useCallback(
    async (docItem: OnboardingDocument, file: File) => {
      if (file.size <= 0 || file.size > MAX_PDF_BYTES) {
        throw new Error('PDF file must be between 1 byte and 25 MB.');
      }
      const bytes = await file.arrayBuffer();
      const res = await apiFetch(
        `/api/onboarding/pdfs/${encodeURIComponent(docItem.id)}/upload?fileName=${encodeURIComponent(file.name)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/pdf' },
          body: bytes,
        }
      );
      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errJson.error || `Failed to upload draft PDF (${res.status})`);
      }
      await reloadWorkspaceState();
    },
    [reloadWorkspaceState]
  );

  const updateOnboardingDoc = useCallback(
    async (
      docId: string,
      updates: Partial<
        Pick<
          OnboardingDocument,
          'title' | 'docType' | 'sortOrder' | 'published' | 'draftTitle' | 'draftDocType'
        >
      >
    ) => {
      await apiJson(`/api/onboarding/docs/${encodeURIComponent(docId)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      await reloadWorkspaceState();
    },
    [reloadWorkspaceState]
  );

  const publishOnboardingDoc = useCallback(
    async (docId: string) => {
      await apiJson(`/api/onboarding/docs/${encodeURIComponent(docId)}/publish`, {
        method: 'POST',
      });
      await reloadWorkspaceState();
    },
    [reloadWorkspaceState]
  );

  const reorderOnboardingDocs = useCallback(
    async (orderedIds: string[]) => {
      await apiJson('/api/onboarding/docs/reorder', {
        method: 'POST',
        body: JSON.stringify({ orderedIds }),
      });
      await reloadWorkspaceState();
    },
    [reloadWorkspaceState]
  );

  const deleteOnboardingDoc = useCallback(
    async (docId: string) => {
      await apiJson(`/api/onboarding/docs/${encodeURIComponent(docId)}`, { method: 'DELETE' });
      await reloadWorkspaceState();
    },
    [reloadWorkspaceState]
  );

  // Client Invoices
  const createClientInvoice = useCallback(
    async (input: {
      clientId: string;
      invoiceNumber: string;
      title?: string;
      amount: number;
      currency?: string;
      dueDate: string;
      status?: InvoiceStatus;
      paymentLink?: string;
      visibleToClient?: boolean;
      pdfFile?: File | null;
    }): Promise<string | null> => {
      if (input.pdfFile && (input.pdfFile.size <= 0 || input.pdfFile.size > MAX_PDF_BYTES)) {
        throw new Error('Invoice PDF must be between 1 byte and 25 MB.');
      }
      const created = await apiJson<{ invoice: ClientInvoice }>('/api/invoices', {
        method: 'POST',
        body: JSON.stringify({
          clientId: input.clientId,
          invoiceNumber: input.invoiceNumber,
          title: input.title,
          amount: input.amount,
          currency: input.currency,
          dueDate: input.dueDate || todayKey,
          status: input.status,
          paymentLink: input.paymentLink,
          visibleToClient: input.visibleToClient,
          fileName: input.pdfFile ? input.pdfFile.name : '',
        }),
      });
      const invoiceId = created.invoice.id;

      if (input.pdfFile) {
        try {
          const bytes = await input.pdfFile.arrayBuffer();
          const upRes = await apiFetch(
            `/api/invoices/${encodeURIComponent(invoiceId)}/upload?fileName=${encodeURIComponent(input.pdfFile.name)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/pdf' },
              body: bytes,
            }
          );
          if (!upRes.ok) {
            const errJson = (await upRes.json().catch(() => ({}))) as { error?: string };
            throw new Error(errJson.error || `Invoice PDF upload failed (${upRes.status})`);
          }
        } catch (err) {
          await apiFetch(`/api/invoices/${encodeURIComponent(invoiceId)}`, {
            method: 'DELETE',
          }).catch(() => {});
          throw err;
        }
      }
      await reloadWorkspaceState();
      return invoiceId;
    },
    [todayKey, reloadWorkspaceState]
  );

  const updateClientInvoice = useCallback(
    async (
      invoiceId: string,
      updates: Partial<
        Pick<
          ClientInvoice,
          | 'invoiceNumber'
          | 'title'
          | 'amount'
          | 'currency'
          | 'dueDate'
          | 'status'
          | 'paymentLink'
          | 'visibleToClient'
        >
      >,
      pdfFile?: File | null
    ) => {
      if (pdfFile && (pdfFile.size <= 0 || pdfFile.size > MAX_PDF_BYTES)) {
        throw new Error('Invoice PDF must be between 1 byte and 25 MB.');
      }
      await apiJson(`/api/invoices/${encodeURIComponent(invoiceId)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      if (pdfFile) {
        const bytes = await pdfFile.arrayBuffer();
        const upRes = await apiFetch(
          `/api/invoices/${encodeURIComponent(invoiceId)}/upload?fileName=${encodeURIComponent(pdfFile.name)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/pdf' },
            body: bytes,
          }
        );
        if (!upRes.ok) {
          const errJson = (await upRes.json().catch(() => ({}))) as { error?: string };
          throw new Error(errJson.error || `Invoice PDF upload failed (${upRes.status})`);
        }
      }
      await reloadWorkspaceState();
    },
    [reloadWorkspaceState]
  );

  const deleteClientInvoice = useCallback(
    async (invoiceId: string) => {
      await apiJson(`/api/invoices/${encodeURIComponent(invoiceId)}`, { method: 'DELETE' });
      await reloadWorkspaceState();
    },
    [reloadWorkspaceState]
  );

  const fetchAuthorizedPdfBytes = useCallback(async (url: string): Promise<ArrayBuffer> => {
    const res = await apiFetch(url);
    if (!res.ok) {
      const errJson = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errJson.error || `Unable to load document (${res.status})`);
    }
    return res.arrayBuffer();
  }, []);

  const clientBriefSummary = useMemo(() => {
    const activeProjectIds = new Set(
      projects
        .filter((p) => p.status !== 'archived' && p.status !== 'completed')
        .map((p) => p.id)
    );
    const inNext7Days = (d: string) => {
      if (!d) return false;
      const target = new Date(`${d}T12:00:00Z`).getTime();
      const now = new Date(`${todayKey}T12:00:00Z`).getTime();
      const diff = (target - now) / (1000 * 60 * 60 * 24);
      return diff >= 0 && diff <= 7;
    };

    return {
      upcomingProjects: projects.filter(
        (p) => activeProjectIds.has(p.id) && p.deadline && inNext7Days(p.deadline)
      ),
      overdueProjectTasks: tasks.filter((t) => !t.completed && t.dueDate && t.dueDate < todayKey).slice(0, 6),
      upcomingProjectTasks: tasks.filter((t) => !t.completed && t.dueDate && inNext7Days(t.dueDate)).slice(0, 6),
      pendingDeliverables: deliverables
        .filter((d) => d.status === 'ready_for_review' || d.status === 'changes_requested')
        .slice(0, 6),
      upcomingMeetings: meetings.filter((m) => m.dateKey >= todayKey && inNext7Days(m.dateKey)).slice(0, 6),
    };
  }, [projects, tasks, deliverables, meetings, todayKey]);

  return {
    clients,
    workspaces,
    clientUsers,
    onboardingDocs,
    invoices,
    projects,
    tasks,
    deliverables,
    updates,
    meetings,
    reports,
    workspaceLoading,
    clientBriefSummary,
    reloadWorkspaceState,
    createClientLogin,
    resetClientUserPassword,
    setClientUserActive,
    createClient,
    updateClient,
    publishOnboardingIntro,
    deleteClient,
    createProject,
    updateProject,
    deleteProject,
    createProjectTask,
    updateProjectTask,
    toggleProjectTaskComplete,
    deleteProjectTask,
    createDeliverable,
    updateDeliverableMeta,
    addDeliverableVersion,
    respondToDeliverable,
    deleteDeliverable,
    createProjectUpdate,
    updateProjectUpdate,
    deleteProjectUpdate,
    createProjectMeeting,
    updateProjectMeeting,
    deleteProjectMeeting,
    saveProjectReport,
    toggleReportPublish,
    deleteProjectReport,
    uploadOnboardingPdf,
    replaceOnboardingPdf,
    updateOnboardingDoc,
    publishOnboardingDoc,
    reorderOnboardingDocs,
    deleteOnboardingDoc,
    createClientInvoice,
    updateClientInvoice,
    deleteClientInvoice,
    fetchAuthorizedPdfBytes,
  };
}
