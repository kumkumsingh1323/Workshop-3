import axios, { AxiosError } from 'axios';
import type {
  AlarmDraftInput,
  AssistantExchangeResponse,
  AuthResponse,
  CalendarEvent,
  ChatMessage,
  ConfirmationDecisionResponse,
  DailyAgendaResponse,
  EventDraftInput,
  GoogleCalendarStatus,
  NotificationListResponse,
  PendingConfirmation,
  Task,
  TaskAlarm,
  TaskAnalytics,
  TaskDraftInput,
  TaskStatus,
  User,
} from '../types/smarttask';

// Keep JWT exclusively in JS memory (never localStorage/sessionStorage)
let inMemoryToken: string | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function setAuthToken(token: string | null) {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorizedCallback = handler;
}

const API_BASE_URL = (import.meta.env.VITE_API_URL as string | undefined)?.trim() || '';

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  if (inMemoryToken) {
    config.headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ detail?: string }>) => {
    const reqUrl = error.config?.url || '';
    if (
      error.response?.status === 401 &&
      !reqUrl.includes('/api/auth/login') &&
      !reqUrl.includes('/api/auth/register') &&
      inMemoryToken
    ) {
      inMemoryToken = null;
      if (onUnauthorizedCallback) {
        onUnauthorizedCallback();
      }
    }
    return Promise.reject(error);
  }
);

export function extractErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const detail = err.response?.data?.detail;
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail) && detail.length > 0) {
      return detail.map((d: { msg?: string }) => d.msg || 'Validation error').join(' ');
    }
    return err.message || 'Request failed.';
  }
  if (err instanceof Error) return err.message;
  return 'An unexpected error occurred.';
}

// ---------------- Auth & Profile ----------------

export async function registerUser(payload: {
  full_name: string;
  email: string;
  password: string;
  timezone: string;
  seed_sample?: boolean;
}): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/api/auth/register', payload);
  return data;
}

export async function loginUser(payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/api/auth/login', payload);
  return data;
}

export async function logoutUser(): Promise<void> {
  await api.post('/api/auth/logout');
}

export async function fetchMe(): Promise<User> {
  const { data } = await api.get<User>('/api/auth/me');
  return data;
}

export async function updateProfile(payload: {
  full_name?: string;
  timezone?: string;
}): Promise<User> {
  const { data } = await api.put<User>('/api/auth/me', payload);
  return data;
}

export async function changePassword(payload: {
  current_password: string;
  new_password: string;
}): Promise<{ message: string }> {
  const { data } = await api.post<{ message: string }>('/api/auth/change-password', payload);
  return data;
}

// ---------------- Tasks ----------------

export async function fetchTasks(params?: {
  search?: string;
  category?: string;
  priority?: string;
  status?: string;
  deadline?: string;
  overdue_only?: boolean;
}): Promise<Task[]> {
  const { data } = await api.get<Task[]>('/api/tasks', { params });
  return data;
}

export async function fetchTaskAnalytics(): Promise<TaskAnalytics> {
  const { data } = await api.get<TaskAnalytics>('/api/tasks/analytics');
  return data;
}

export async function requestCreateTask(payload: TaskDraftInput): Promise<PendingConfirmation> {
  const { data } = await api.post<PendingConfirmation>('/api/tasks', payload);
  return data;
}

export async function requestUpdateTask(
  taskId: number,
  payload: Partial<TaskDraftInput>
): Promise<PendingConfirmation> {
  const { data } = await api.put<PendingConfirmation>(`/api/tasks/${taskId}`, payload);
  return data;
}

export async function requestCompleteTask(taskId: number): Promise<PendingConfirmation> {
  const { data } = await api.patch<PendingConfirmation>(`/api/tasks/${taskId}/complete`);
  return data;
}

export async function requestChangeTaskStatus(
  taskId: number,
  status: TaskStatus
): Promise<PendingConfirmation> {
  const { data } = await api.patch<PendingConfirmation>(`/api/tasks/${taskId}/status`, { status });
  return data;
}

export async function requestDeleteTask(taskId: number): Promise<PendingConfirmation> {
  const { data } = await api.delete<PendingConfirmation>(`/api/tasks/${taskId}`);
  return data;
}

// ---------------- Calendar & Events ----------------

export async function fetchEvents(params?: {
  start?: string;
  end?: string;
  category?: string;
}): Promise<CalendarEvent[]> {
  const { data } = await api.get<CalendarEvent[]>('/api/events', { params });
  return data;
}

export async function fetchUpcomingEvents(limit = 20): Promise<CalendarEvent[]> {
  const { data } = await api.get<CalendarEvent[]>('/api/events/upcoming', { params: { limit } });
  return data;
}

export async function fetchMonthlyCalendar(year: number, month: number): Promise<{ events: CalendarEvent[] }> {
  const { data } = await api.get<{ events: CalendarEvent[] }>('/api/calendar/month', {
    params: { year, month },
  });
  return data;
}

export async function fetchWeeklyCalendar(dateStr: string): Promise<{
  week_start: string;
  week_end: string;
  events: CalendarEvent[];
}> {
  const { data } = await api.get('/api/calendar/week', { params: { date: dateStr } });
  return data;
}

export async function fetchDailyAgenda(dateStr: string): Promise<DailyAgendaResponse> {
  const { data } = await api.get<DailyAgendaResponse>('/api/calendar/day', {
    params: { date: dateStr },
  });
  return data;
}

export async function requestCreateEvent(payload: EventDraftInput): Promise<PendingConfirmation> {
  const { data } = await api.post<PendingConfirmation>('/api/events', payload);
  return data;
}

export async function requestUpdateEvent(
  eventId: number,
  payload: Partial<EventDraftInput>
): Promise<PendingConfirmation> {
  const { data } = await api.put<PendingConfirmation>(`/api/events/${eventId}`, payload);
  return data;
}

export async function requestRescheduleEvent(
  eventId: number,
  payload: { start_time: string; end_time: string; timezone?: string }
): Promise<PendingConfirmation> {
  const { data } = await api.patch<PendingConfirmation>(`/api/events/${eventId}/reschedule`, payload);
  return data;
}

export async function requestDeleteEvent(eventId: number): Promise<PendingConfirmation> {
  const { data } = await api.delete<PendingConfirmation>(`/api/events/${eventId}`);
  return data;
}

// ---------------- Confirmations ----------------

export async function fetchPendingConfirmations(
  status: string = 'pending'
): Promise<PendingConfirmation[]> {
  const { data } = await api.get<PendingConfirmation[]>('/api/confirmations', {
    params: { status },
  });
  return data;
}

export async function confirmPendingChange(
  confirmationId: string
): Promise<ConfirmationDecisionResponse> {
  const { data } = await api.post<ConfirmationDecisionResponse>(
    `/api/confirmations/${confirmationId}/confirm`
  );
  return data;
}

export async function cancelPendingChange(
  confirmationId: string
): Promise<ConfirmationDecisionResponse> {
  const { data } = await api.post<ConfirmationDecisionResponse>(
    `/api/confirmations/${confirmationId}/cancel`
  );
  return data;
}

// ---------------- Notifications ----------------

export async function fetchNotifications(unreadOnly = false): Promise<NotificationListResponse> {
  const { data } = await api.get<NotificationListResponse>('/api/notifications', {
    params: { unread_only: unreadOnly },
  });
  return data;
}

export async function markNotificationRead(id: number): Promise<void> {
  await api.patch(`/api/notifications/${id}/read`);
}

export async function markAllNotificationsRead(): Promise<void> {
  await api.patch('/api/notifications/read-all');
}

export async function deleteNotification(id: number): Promise<void> {
  await api.delete(`/api/notifications/${id}`);
}

// ---------------- Google Calendar Optional Integration ----------------

export async function fetchGoogleCalendarStatus(): Promise<GoogleCalendarStatus> {
  const { data } = await api.get<GoogleCalendarStatus>('/api/calendar/google/status');
  return data;
}

export async function fetchGoogleAuthUrl(): Promise<{ auth_url: string }> {
  const { data } = await api.get<{ auth_url: string }>('/api/calendar/google/auth-url');
  return data;
}

export async function disconnectGoogleCalendar(): Promise<void> {
  await api.post('/api/calendar/google/disconnect');
}

// ---------------- AI Draft ----------------

export async function requestAiDraft(prompt: string, timezone: string): Promise<PendingConfirmation> {
  const { data } = await api.post<PendingConfirmation>('/api/ai/draft', { prompt, timezone });
  return data;
}

// ---------------- Alarms ----------------

export async function fetchAlarms(): Promise<TaskAlarm[]> {
  const { data } = await api.get<TaskAlarm[]>('/api/alarms');
  return data;
}

export async function requestCreateAlarm(payload: AlarmDraftInput): Promise<PendingConfirmation> {
  const { data } = await api.post<PendingConfirmation>('/api/alarms', payload);
  return data;
}

export async function requestUpdateAlarm(
  alarmId: number,
  payload: Partial<AlarmDraftInput>
): Promise<PendingConfirmation> {
  const { data } = await api.put<PendingConfirmation>(`/api/alarms/${alarmId}`, payload);
  return data;
}

export async function requestDeleteAlarm(alarmId: number): Promise<PendingConfirmation> {
  const { data } = await api.delete<PendingConfirmation>(`/api/alarms/${alarmId}`);
  return data;
}

export async function toggleAlarmEnabled(alarmId: number): Promise<TaskAlarm> {
  const { data } = await api.patch<TaskAlarm>(`/api/alarms/${alarmId}/toggle`);
  return data;
}

export async function acknowledgeAlarm(alarmId: number): Promise<TaskAlarm> {
  const { data } = await api.post<TaskAlarm>(`/api/alarms/${alarmId}/ack`);
  return data;
}

// ---------------- AI Assistant Chat ----------------

export async function fetchAssistantMessages(): Promise<ChatMessage[]> {
  const { data } = await api.get<ChatMessage[]>('/api/assistant/messages');
  return data;
}

export async function sendAssistantMessage(
  message: string,
  timezone: string
): Promise<AssistantExchangeResponse> {
  const { data } = await api.post<AssistantExchangeResponse>('/api/assistant/chat', {
    message,
    timezone,
  });
  return data;
}

export async function clearAssistantMessages(): Promise<{ cleared: number }> {
  const { data } = await api.delete<{ cleared: number }>('/api/assistant/messages');
  return data;
}

// ---------------- Sample Workspace Seeder ----------------

export async function seedWorkspaceSampleData(): Promise<{
  message: string;
  tasks_added: number;
  events_added: number;
  alarms_added: number;
}> {
  const { data } = await api.post<{
    message: string;
    tasks_added: number;
    events_added: number;
    alarms_added: number;
  }>('/api/workspace/seed-sample');
  return data;
}
