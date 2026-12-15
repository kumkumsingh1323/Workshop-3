export type NavPage =
  | 'dashboard'
  | 'tasks'
  | 'calendar'
  | 'alarms'
  | 'assistant'
  | 'upcoming'
  | 'completed'
  | 'analytics'
  | 'notifications'
  | 'settings';

export type TaskPriority = 'High' | 'Medium' | 'Low';
export type TaskStatus = 'To Do' | 'In Progress' | 'Completed';

export interface User {
  id: number;
  full_name: string;
  email: string;
  timezone: string;
  avatar_url?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: User;
}

export interface Task {
  id: number;
  user_id: number;
  title: string;
  description: string;
  category: string;
  priority: TaskPriority;
  status: TaskStatus;
  due_date: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  is_overdue: boolean;
}

export interface TaskDraftInput {
  title: string;
  description: string;
  category: string;
  priority: TaskPriority;
  status: TaskStatus;
  due_date: string | null;
}

export interface CalendarEvent {
  id: number;
  user_id: number;
  title: string;
  description: string;
  location: string;
  category: string;
  priority: TaskPriority;
  start_time: string;
  end_time: string;
  timezone: string;
  all_day: boolean;
  google_event_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface EventDraftInput {
  title: string;
  description: string;
  location: string;
  category: string;
  priority: TaskPriority;
  start_time: string;
  end_time: string;
  timezone: string;
  all_day: boolean;
}

export interface PendingConfirmation {
  confirmation_id: string;
  entity_type: 'task' | 'event' | 'alarm' | 'google_event';
  entity_id: string | null;
  action: 'create' | 'update' | 'complete' | 'status_change' | 'reschedule' | 'delete';
  status: 'pending' | 'confirmed' | 'cancelled' | 'expired';
  original_data: Record<string, unknown> | null;
  proposed_data: Record<string, unknown>;
  summary: string;
  expires_at: string;
  processed_at: string | null;
  created_at: string;
}

export interface ConfirmationDecisionResponse {
  confirmation: PendingConfirmation;
  applied: boolean;
  message: string;
  result: Record<string, unknown> | null;
}

export interface WeeklyProgressPoint {
  day: string;
  date: string;
  created: number;
  completed: number;
  due: number;
}

export interface MonthlyProgressPoint {
  week: string;
  range: string;
  created: number;
  completed: number;
}

export interface PriorityDistPoint {
  key: string;
  name: string;
  count: number;
  fill: string;
}

export interface CategoryDistPoint {
  category: string;
  total: number;
  completed: number;
  pending: number;
}

export interface TaskAnalytics {
  total_tasks: number;
  completed_tasks: number;
  pending_tasks: number;
  in_progress_tasks: number;
  overdue_tasks: number;
  productivity_percentage: number;
  weekly_progress: WeeklyProgressPoint[];
  monthly_progress: MonthlyProgressPoint[];
  priority_distribution: PriorityDistPoint[];
  category_distribution: CategoryDistPoint[];
  upcoming_deadlines: Task[];
}

export interface NotificationItem {
  id: number;
  user_id: number;
  title: string;
  message: string;
  type: 'overdue' | 'upcoming_deadline' | 'event_reminder' | 'confirmation' | 'system';
  related_entity_type?: string | null;
  related_entity_id?: number | null;
  is_read: boolean;
  created_at: string;
}

export interface NotificationListResponse {
  notifications: NotificationItem[];
  unread_count: number;
}

export interface GoogleCalendarStatus {
  oauth_configured: boolean;
  connected: boolean;
  sync_active: boolean;
  google_email: string | null;
  message: string;
}

export interface DailyAgendaResponse {
  date: string;
  events: CalendarEvent[];
  tasks_due: Task[];
}

export type AlarmRepeatRule = 'once' | 'daily' | 'weekdays';
export type AlarmTone = 'warm_chime' | 'gentle_bell' | 'soft_pulse';

export interface TaskAlarm {
  id: number;
  user_id: number;
  title: string;
  notes: string;
  alarm_time: string;
  lead_minutes: number;
  repeat_rule: AlarmRepeatRule;
  tone: AlarmTone;
  is_enabled: boolean;
  linked_entity_type?: 'task' | 'event' | 'custom' | null;
  linked_entity_id?: number | null;
  last_triggered_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AlarmDraftInput {
  title: string;
  notes: string;
  alarm_time: string;
  lead_minutes: number;
  repeat_rule: AlarmRepeatRule;
  tone: AlarmTone;
  is_enabled: boolean;
  linked_entity_type?: 'task' | 'event' | 'custom';
  linked_entity_id?: number | null;
}

export interface RingingAlarm {
  key: string;
  source: 'custom' | 'task' | 'event';
  sourceId: number;
  title: string;
  notes: string;
  scheduledAt: string;
  tone: AlarmTone;
  repeatRule?: AlarmRepeatRule;
  priority?: TaskPriority;
}

export interface ChatMessage {
  id: number;
  user_id: number;
  role: 'user' | 'assistant';
  content: string;
  suggested_confirmation_id?: string | null;
  confirmation?: PendingConfirmation | null;
  created_at: string;
}

export interface AssistantExchangeResponse {
  user_message: ChatMessage;
  assistant_message: ChatMessage;
  confirmation: PendingConfirmation | null;
}
