import type {
  AiConversation,
  AiMemoryItem,
  Alarm,
  AppNotification,
  AppSettings,
  CalendarEvent,
  CustomTracker,
  DayContext,
  DiaryLogEntry,
  ExportHistoryItem,
  FocusSession,
  Goal,
  Habit,
  HandwritingGlyphDB,
  HandwritingProfileRecord,
  JournalEntry,
  NoteItem,
  Routine,
  StudySession,
  StudySubject,
  Task,
  TrackerEntry,
  UserProfile,
  WaterIntake,
  WaterLogEntry,
  WorkProject,
  WorkSession,
} from '../types';
import { queueOfflineMutation } from '../utils/offlineStorage';

export interface BootstrapData {
  user: UserProfile;
  today: string;
  settings: AppSettings;
  dayContext: DayContext;
  routines: Routine[];
  routineOccurrences: Array<{
    routineId: string;
    date: string;
    status: string;
    completedAt: string | null;
    skippedReason: string | null;
  }>;
  tasks: Task[];
  alarms: Alarm[];
  diaryLogs: DiaryLogEntry[];
  waterIntake: WaterIntake;
  waterEntries: WaterLogEntry[];
  trackerEntries: TrackerEntry[];
  customTrackers: CustomTracker[];
  events: CalendarEvent[];
  goals: Goal[];
  habits: Habit[];
  studySubjects: StudySubject[];
  studySessions: StudySession[];
  workProjects: WorkProject[];
  workSessions: WorkSession[];
  focusSessions: FocusSession[];
  notes: NoteItem[];
  journals: JournalEntry[];
  handwritingProfiles: HandwritingProfileRecord[];
  handwritingGlyphs: HandwritingGlyphDB[];
  aiMemories: AiMemoryItem[];
  exportHistory: ExportHistoryItem[];
  notifications: AppNotification[];
  aiConversations: AiConversation[];
  storageStats: {
    dbPath: string;
    sizeBytes: number;
    counts: Record<string, number>;
  };
}

const NON_QUEUEABLE_PREFIXES = ['/api/auth/', '/api/ai/', '/api/backup/'];

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const method = (options?.method || 'GET').toUpperCase() as 'GET' | 'POST' | 'PUT' | 'DELETE';
  let res: Response;
  try {
    res = await fetch(url, {
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(options?.headers ?? {}),
      },
      ...options,
    });
  } catch (networkErr) {
    // Only queue safe workspace CRUD mutations when offline / network unreachable
    const canQueue =
      method !== 'GET' && !NON_QUEUEABLE_PREFIXES.some((prefix) => url.startsWith(prefix));
    if (canQueue) {
      try {
        const bodyObj = options?.body ? JSON.parse(options.body as string) : undefined;
        queueOfflineMutation(url, method, bodyObj);
      } catch {
        // ignore malformed offline queue body
      }
      return { ok: true, offlineQueued: true } as unknown as T;
    }
    throw networkErr;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError((data as { error?: string }).error || `Request failed (${res.status})`, res.status);
  }
  return data as T;
}

export const api = {
  get: <T>(url: string) => request<T>(url),
  post: <T>(url: string, body?: unknown) =>
    request<T>(url, { method: 'POST', body: JSON.stringify(body ?? {}) }),
  put: <T>(url: string, body?: unknown) =>
    request<T>(url, { method: 'PUT', body: JSON.stringify(body ?? {}) }),
  del: <T>(url: string) => request<T>(url, { method: 'DELETE' }),
};
