export type ThemeMode = 'light' | 'dark' | 'system';
export type PriorityLevel = 'high' | 'medium' | 'low' | 'none';
export type RecurrenceType = 'once' | 'daily' | 'weekdays' | 'custom';
export type RoutinePeriod = 'morning' | 'workday' | 'evening';
export type MoodLevel = '' | 'rough' | 'low' | 'okay' | 'good' | 'great';
export type MedsStatus = '' | 'taken' | 'not_yet' | 'none_today';
export type SyncStatus = 'synced' | 'saving' | 'offline' | 'error';

export type OptionalSectionId =
  | 'contentCalendar'
  | 'monthlyGoals'
  | 'checkIn'
  | 'reminders'
  | 'brainDump'
  | 'garden';

export interface AuthUserSession {
  id: string;
  username: string;
  role: 'owner' | 'client';
  clientId: string | null;
  clientName?: string;
  displayName: string;
  active: boolean;
  googleEmail: string | null;
}

export interface ClientAccountSummary {
  id: string;
  username: string;
  role: 'client';
  clientId: string;
  displayName: string;
  active: boolean;
  googleEmail: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile {
  uid: string;
  name: string;
  city: string;
  country: string;
  timezone: string;
  wakeTime: string;
  bedTime: string;
  preferredRefreshTime: string;
  theme: ThemeMode;
  tasksSource: 'planner' | 'google_tasks';
  googleTasksListId: string;
  contentCalendarSheetUrl: string;
  contentCalendarRange: string;
  monthlyGoalsSourceType: 'none' | 'google_doc' | 'google_sheet';
  monthlyGoalsSourceUrl: string;
  monthlyGoalsSheetRange: string;
  monthlyGoals?: string[];
  monthlyGoalsTitle?: string;
  hiddenSections: OptionalSectionId[];
  xpPerTask: number;
  blossomsPerTask: number;
  xpPerRoutine: number;
  blossomsPerRoutine: number;
  showGardenBackdrop: boolean;
  focusMinutes: number;
  breakMinutes: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlannerTask {
  id: string;
  uid: string;
  title: string;
  priority: PriorityLevel;
  estimatedMinutes: number;
  dueDate: string;
  isTop3: boolean;
  top3Order: number;
  top3Date: string;
  recurrence: RecurrenceType;
  customDays: number[];
  completed: boolean;
  completedDate: string;
  externalSource: 'planner' | 'google_tasks';
  externalTaskId: string;
  externalListId: string;
  externalSynced: boolean;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoutineItem {
  id: string;
  uid: string;
  period: RoutinePeriod;
  title: string;
  time: string;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DailyLog {
  uid: string;
  dateKey: string;
  sleepHours: number;
  mood: MoodLevel;
  energy: number;
  lowEnergyMode: boolean;
  medsStatus: MedsStatus;
  completedRoutineIds: string[];
  completedRecurringTaskIds: string[];
  rewardedKeys: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WeatherSnapshot {
  tempC: number | null;
  condition: string;
  emoji: string;
  filmingNote: string;
  city: string;
  fetchedAt: string;
  error?: string;
}

export interface ContentBriefItem {
  title: string;
  format: string;
  visualStatus: string;
  captionStatus: string;
  assignee: string;
  needsAttention: boolean;
  note: string;
}

export interface EmailBriefItem {
  threadId: string;
  sender: string;
  subject: string;
  summary: string;
  actionTag: string;
  priority: string;
  sourceUrl: string;
}

export interface CalendarBriefEvent {
  id: string;
  title: string;
  timeLabel: string;
  startIso: string;
  endIso: string;
  prepNote: string;
  htmlLink: string;
}

export interface SuggestedPriorityItem {
  id: string;
  title: string;
  priority: 'high' | 'medium' | 'low';
  source: string;
  reason: string;
}

export interface MorningBrief {
  uid: string;
  dateKey: string;
  weather: WeatherSnapshot;
  contentItems: ContentBriefItem[];
  contentStatus: 'connected' | 'not_connected' | 'error';
  contentSummary: string;
  emails: EmailBriefItem[];
  coldOutreachSummary: string;
  emailStatus: 'connected' | 'not_connected' | 'error';
  events: CalendarBriefEvent[];
  calendarStatus: 'connected' | 'not_connected' | 'error';
  suggestedPriorities: SuggestedPriorityItem[];
  dailyNote: string;
  monthlyGoals: string[];
  monthlyGoalsTitle: string;
  monthlyGoalsStatus: 'connected' | 'not_connected' | 'error';
  lastRefreshed: Record<string, string>;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReminderItem {
  id: string;
  uid: string;
  title: string;
  dateKey: string;
  recurrence: 'once' | 'daily' | 'weekly' | 'monthly';
  completed: boolean;
  completedDates: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BrainDumpNote {
  id: string;
  uid: string;
  content: string;
  convertedTaskId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FocusTimerState {
  uid: string;
  taskId: string;
  taskTitle: string;
  mode: 'focus' | 'break';
  status: 'idle' | 'running' | 'paused' | 'completed';
  durationSeconds: number;
  targetEndAtMs: number;
  pausedRemainingSeconds: number;
  updatedAt?: unknown;
}

export interface GardenState {
  uid: string;
  xp: number;
  blossoms: number;
  unlockedDecorations: string[];
  activeDecorations: string[];
  rewardedOnceTaskIds: string[];
  updatedAt?: unknown;
}

export interface RewardHistoryEntry {
  id: string;
  uid: string;
  type: 'earn' | 'unlock';
  label: string;
  xpDelta: number;
  blossomsDelta: number;
  dateKey: string;
  createdAt?: unknown;
}

export interface GardenCatalogItem {
  id: string;
  name: string;
  emoji: string;
  cost: number;
  description: string;
  category: 'flower' | 'companion';
}

export type AppNavTab =
  | 'dashboard'
  | 'onboarding'
  | 'meetings'
  | 'reports'
  | 'billing'
  | 'garden'
  | 'settings'
  | 'clients';

export type WorkspaceRole = 'owner' | 'client';

export type ProjectStatus = 'planning' | 'active' | 'on_hold' | 'completed' | 'archived';
export type ProjectTaskStatus = 'todo' | 'in_progress' | 'blocked' | 'done';
export type DeliverableStatus = 'draft' | 'ready_for_review' | 'changes_requested' | 'approved';
export type ProjectUpdateKind = 'update' | 'milestone' | 'internal_note';
export type ReportStatus = 'draft' | 'published';
export type OnboardingDocType = 'Welcome Packet' | 'Service Agreement' | 'Project Scope' | 'Other';
export type InvoiceStatus = 'due' | 'paid' | 'overdue';

export interface ClientRecord {
  id: string;
  ownerUid: string;
  name: string;
  company: string;
  contactName: string;
  contactEmail: string;
  notes: string;
  status: 'active' | 'archived';
  assignedEmails?: string[];
  onboardingIntro?: string;
  onboardingActive?: boolean;
  contentHubUrl?: string;
  billingEnabled?: boolean;
  paymentLink?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ClientWorkspace {
  id: string;
  ownerUid: string;
  clientId: string;
  name: string;
  assignedEmails: string[];
  onboardingIntro: string;
  onboardingIntroDraft?: string;
  onboardingIntroHasDraft?: boolean;
  onboardingActive: boolean;
  contentHubUrl: string;
  billingEnabled: boolean;
  paymentLink: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OnboardingDocument {
  id: string;
  ownerUid: string;
  clientId: string;
  assignedEmails: string[];
  clientViewerEmails: string[];
  title: string;
  docType: OnboardingDocType;
  sortOrder: number;
  published: boolean;
  storageKey: string;
  fileName: string;
  fileSize: number;
  fileVersion: number;
  publishedAt: string;
  hasDraft?: boolean;
  draftTitle?: string;
  draftDocType?: OnboardingDocType;
  draftStorageKey?: string;
  draftFileName?: string;
  draftFileSize?: number;
  draftVersion?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ClientInvoice {
  id: string;
  ownerUid: string;
  clientId: string;
  clientName: string;
  assignedEmails: string[];
  clientViewerEmails: string[];
  visibleToClient: boolean;
  invoiceNumber: string;
  title: string;
  amount: number;
  currency: string;
  dueDate: string;
  status: InvoiceStatus;
  paymentLink: string;
  storageKey: string;
  fileName: string;
  paidAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ClientProject {
  id: string;
  ownerUid: string;
  clientId: string;
  clientName: string;
  assignedEmails: string[];
  name: string;
  description: string;
  status: ProjectStatus;
  deadline: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProjectTask {
  id: string;
  ownerUid: string;
  projectId: string;
  projectName: string;
  clientId: string;
  assignedEmails: string[];
  clientViewerEmails: string[];
  visibleToClient: boolean;
  title: string;
  status: ProjectTaskStatus;
  priority: PriorityLevel;
  assignee: string;
  dueDate: string;
  estimatedMinutes: number;
  assignedToClient?: boolean;
  showInPlanner: boolean;
  isTop3: boolean;
  top3Order: number;
  top3Date: string;
  completed: boolean;
  completedDate: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DeliverableVersion {
  version: number;
  url: string;
  fileLabel: string;
  note: string;
  uploadedAt: string;
}

export interface DeliverableApproval {
  version: number;
  decision: 'ready_for_review' | 'changes_requested' | 'approved' | 'comment';
  actorName: string;
  actorEmail: string;
  comment: string;
  actedAt: string;
}

export interface ProjectDeliverable {
  id: string;
  ownerUid: string;
  projectId: string;
  projectName: string;
  clientId: string;
  assignedEmails: string[];
  clientViewerEmails: string[];
  visibleToClient: boolean;
  title: string;
  description: string;
  url: string;
  fileLabel: string;
  currentVersion: number;
  status: DeliverableStatus;
  versions: DeliverableVersion[];
  approvals: DeliverableApproval[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProjectUpdate {
  id: string;
  ownerUid: string;
  projectId: string;
  projectName: string;
  clientId: string;
  assignedEmails: string[];
  clientViewerEmails: string[];
  visibleToClient: boolean;
  kind: ProjectUpdateKind;
  title: string;
  body: string;
  dueDate: string;
  completed: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProjectMeeting {
  id: string;
  ownerUid: string;
  projectId: string;
  projectName: string;
  clientId: string;
  assignedEmails: string[];
  clientViewerEmails: string[];
  visibleToClient: boolean;
  title: string;
  dateKey: string;
  timeLabel: string;
  meetingLink: string;
  summaryNotes: string;
  agenda?: string;
  recap?: string;
  decisions?: string[];
  actionItems?: string[];
  externalEventId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProjectReport {
  id: string;
  ownerUid: string;
  projectId: string;
  projectName: string;
  clientId: string;
  assignedEmails: string[];
  clientViewerEmails: string[];
  visibleToClient: boolean;
  status: ReportStatus;
  title: string;
  dateFrom: string;
  dateTo: string;
  completedWork: string[];
  currentTasksAndBlockers: string[];
  deliverableSummary: string[];
  upcomingMilestones: string[];
  nextSteps: string;
  aiSummary: string;
  publishedAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}
