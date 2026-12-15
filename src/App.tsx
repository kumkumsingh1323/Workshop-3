import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlarmClock,
  BarChart3,
  Bell,
  CalendarDays,
  CalendarHeart,
  CheckCircle2,
  Clock,
  Heart,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Menu,
  MessageCircleHeart,
  Plus,
  Settings,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  acknowledgeAlarm,
  cancelPendingChange,
  clearAssistantMessages,
  confirmPendingChange,
  deleteNotification,
  extractErrorMessage,
  fetchAlarms,
  fetchAssistantMessages,
  fetchEvents,
  fetchGoogleCalendarStatus,
  fetchNotifications,
  fetchPendingConfirmations,
  fetchTaskAnalytics,
  fetchTasks,
  logoutUser,
  markAllNotificationsRead,
  markNotificationRead,
  requestAiDraft,
  requestChangeTaskStatus,
  requestCompleteTask,
  requestCreateAlarm,
  requestCreateEvent,
  requestCreateTask,
  requestDeleteAlarm,
  requestDeleteEvent,
  requestDeleteTask,
  requestRescheduleEvent,
  requestUpdateAlarm,
  requestUpdateEvent,
  requestUpdateTask,
  seedWorkspaceSampleData,
  sendAssistantMessage,
  setAuthToken,
  setUnauthorizedHandler,
  toggleAlarmEnabled,
} from './api/client';
import { AlarmFormModal } from './components/AlarmFormModal';
import { AlarmRingingModal } from './components/AlarmRingingModal';
import { AssistantDrawer } from './components/AssistantDrawer';
import { AuthScreen } from './components/AuthScreen';
import { ConfirmationModal } from './components/ConfirmationModal';
import { EventFormModal } from './components/EventFormModal';
import { LoveCursor } from './components/LoveCursor';
import { SmartImage } from './components/SmartImage';
import { TaskFormModal } from './components/TaskFormModal';
import { AlarmsPage, getNextOccurrenceMs } from './pages/AlarmsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { AssistantPage } from './pages/AssistantPage';
import { CalendarPage } from './pages/CalendarPage';
import { DashboardPage } from './pages/DashboardPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { SettingsPage } from './pages/SettingsPage';
import { TasksPage } from './pages/TasksPage';
import type {
  AlarmDraftInput,
  AlarmTone,
  AuthResponse,
  CalendarEvent,
  ChatMessage,
  EventDraftInput,
  GoogleCalendarStatus,
  NavPage,
  NotificationItem,
  PendingConfirmation,
  RingingAlarm,
  Task,
  TaskAlarm,
  TaskAnalytics,
  TaskDraftInput,
  TaskStatus,
  User,
} from './types/smarttask';
import { unlockAudioOnUserGesture } from './utils/alarmAudio';

const NAV_ITEMS: Array<{ id: NavPage; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'tasks', label: 'My Tasks', icon: ListTodo },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'alarms', label: 'Alarms', icon: AlarmClock },
  { id: 'assistant', label: 'AI Assistant', icon: MessageCircleHeart },
  { id: 'upcoming', label: 'Upcoming', icon: Clock },
  { id: 'completed', label: 'Completed', icon: CheckCircle2 },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [tasks, setTasks] = useState<Task[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [alarms, setAlarms] = useState<TaskAlarm[]>([]);
  const [analytics, setAnalytics] = useState<TaskAnalytics | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pendingConfirmations, setPendingConfirmations] = useState<PendingConfirmation[]>([]);
  const [googleStatus, setGoogleStatus] = useState<GoogleCalendarStatus | null>(null);

  const [dataLoading, setDataLoading] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<{
    kind: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Modals
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [rescheduleOnly, setRescheduleOnly] = useState(false);
  const [eventDefaultDate, setEventDefaultDate] = useState<string | undefined>(undefined);

  const [alarmModalOpen, setAlarmModalOpen] = useState(false);
  const [editingAlarm, setEditingAlarm] = useState<TaskAlarm | null>(null);
  const [alarmPrefill, setAlarmPrefill] = useState<{
    title: string;
    notes?: string;
    alarmTimeIso?: string;
    linkedEntityType?: 'task' | 'event' | 'custom';
    linkedEntityId?: number | null;
  } | null>(null);

  const [ringingAlarm, setRingingAlarm] = useState<RingingAlarm | null>(null);
  const [alarmSoundEnabled, setAlarmSoundEnabled] = useState(true);
  const [autoAlarmLeadMinutes, setAutoAlarmLeadMinutes] = useState(0);
  const firedAlarmKeysRef = useRef<Set<string>>(new Set());
  const snoozedUntilRef = useRef<Record<string, { alarm: RingingAlarm; untilMs: number }>>({});

  const [activeConfirmation, setActiveConfirmation] = useState<PendingConfirmation | null>(null);
  const [confirmationBusy, setConfirmationBusy] = useState(false);
  const [confirmationError, setConfirmationError] = useState<string | null>(null);
  const [mutationDraftBusy, setMutationDraftBusy] = useState(false);

  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatSending, setChatSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const showBanner = useCallback((kind: 'success' | 'error' | 'info', text: string) => {
    setBannerMessage({ kind, text });
    window.setTimeout(() => {
      setBannerMessage((curr) => (curr?.text === text ? null : curr));
    }, 5000);
  }, []);

  const clearSession = useCallback(() => {
    setAuthToken(null);
    setUser(null);
    setTasks([]);
    setEvents([]);
    setAlarms([]);
    setAnalytics(null);
    setNotifications([]);
    setUnreadCount(0);
    setPendingConfirmations([]);
    setActiveConfirmation(null);
    setRingingAlarm(null);
    setChatMessages([]);
    setChatError(null);
    firedAlarmKeysRef.current.clear();
    snoozedUntilRef.current = {};
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession();
      showBanner('info', 'Your session expired. Please sign in again.');
    });
  }, [clearSession, showBanner]);

  useEffect(() => {
    const unlock = () => unlockAudioOnUserGesture();
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  const refreshWorkspace = useCallback(async () => {
    if (!user) return;
    setDataLoading(true);
    try {
      const [taskRes, eventRes, alarmRes, chatRes, analyticsRes, notifRes, confRes, gRes] =
        await Promise.all([
          fetchTasks(),
          fetchEvents(),
          fetchAlarms(),
          fetchAssistantMessages(),
          fetchTaskAnalytics(),
          fetchNotifications(),
          fetchPendingConfirmations('pending'),
          fetchGoogleCalendarStatus(),
        ]);
      setTasks(taskRes);
      setEvents(eventRes);
      setAlarms(alarmRes);
      setChatMessages(chatRes);
      setAnalytics(analyticsRes);
      setNotifications(notifRes.notifications);
      setUnreadCount(notifRes.unread_count);
      setPendingConfirmations(confRes);
      setGoogleStatus(gRes);
    } catch (err) {
      showBanner('error', extractErrorMessage(err));
    } finally {
      setDataLoading(false);
    }
  }, [user, showBanner]);

  useEffect(() => {
    if (user) {
      refreshWorkspace();
    }
  }, [user, refreshWorkspace]);

  // Live 1-second background alarm monitor (custom alarms + tasks + events + snoozes)
  useEffect(() => {
    if (!user) return;
    const timer = window.setInterval(() => {
      if (ringingAlarm) return;
      const nowMs = Date.now();

      // 1. Check due snoozed alarms
      for (const [key, entry] of Object.entries(snoozedUntilRef.current)) {
        if (nowMs >= entry.untilMs) {
          delete snoozedUntilRef.current[key];
          setRingingAlarm(entry.alarm);
          return;
        }
      }

      // 2. Check custom persistent alarms
      for (const alarm of alarms) {
        if (!alarm.is_enabled) continue;
        const triggerMs = getNextOccurrenceMs(alarm, nowMs);
        if (triggerMs <= nowMs && triggerMs >= nowMs - 60_000) {
          const occKey = `custom-${alarm.id}-${Math.floor(triggerMs / 60_000)}`;
          if (!firedAlarmKeysRef.current.has(occKey)) {
            firedAlarmKeysRef.current.add(occKey);
            setRingingAlarm({
              key: occKey,
              source: 'custom',
              sourceId: alarm.id,
              title: alarm.title,
              notes: alarm.notes,
              scheduledAt: new Date(triggerMs + alarm.lead_minutes * 60_000).toISOString(),
              tone: alarm.tone,
              repeatRule: alarm.repeat_rule,
            });
            return;
          }
        }
      }

      // 3. Check automatic scheduled task alarms
      for (const task of tasks) {
        if (task.status === 'Completed' || !task.due_date) continue;
        const targetMs = new Date(task.due_date).getTime();
        if (Number.isNaN(targetMs)) continue;
        const triggerMs = targetMs - autoAlarmLeadMinutes * 60_000;
        if (triggerMs <= nowMs && triggerMs >= nowMs - 60_000) {
          const occKey = `task-${task.id}-${Math.floor(triggerMs / 60_000)}`;
          if (!firedAlarmKeysRef.current.has(occKey)) {
            firedAlarmKeysRef.current.add(occKey);
            setRingingAlarm({
              key: occKey,
              source: 'task',
              sourceId: task.id,
              title: task.title,
              notes: task.description || `${task.category} · ${task.priority} priority`,
              scheduledAt: task.due_date,
              tone: 'warm_chime',
              priority: task.priority,
            });
            return;
          }
        }
      }

      // 4. Check automatic calendar event alarms
      for (const ev of events) {
        const targetMs = new Date(ev.start_time).getTime();
        if (Number.isNaN(targetMs)) continue;
        const triggerMs = targetMs - autoAlarmLeadMinutes * 60_000;
        if (triggerMs <= nowMs && triggerMs >= nowMs - 60_000) {
          const occKey = `event-${ev.id}-${Math.floor(triggerMs / 60_000)}`;
          if (!firedAlarmKeysRef.current.has(occKey)) {
            firedAlarmKeysRef.current.add(occKey);
            setRingingAlarm({
              key: occKey,
              source: 'event',
              sourceId: ev.id,
              title: ev.title,
              notes: [ev.location, ev.description].filter(Boolean).join(' · ') || ev.category,
              scheduledAt: ev.start_time,
              tone: 'gentle_bell',
              priority: ev.priority,
            });
            return;
          }
        }
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [user, alarms, tasks, events, ringingAlarm, autoAlarmLeadMinutes]);

  const handleAuthenticated = (auth: AuthResponse) => {
    setAuthToken(auth.access_token);
    setUser(auth.user);
    setActivePage('dashboard');
  };

  const handleLogout = async () => {
    try {
      await logoutUser();
    } catch {
      // ignore errors during logout cleanup
    } finally {
      clearSession();
    }
  };

  // ---------------- Confirmation Queue Handlers ----------------

  const openConfirmation = (pending: PendingConfirmation) => {
    setConfirmationError(null);
    setActiveConfirmation(pending);
    setPendingConfirmations((prev) => {
      if (prev.some((p) => p.confirmation_id === pending.confirmation_id)) return prev;
      return [pending, ...prev];
    });
  };

  const handleConfirmDecision = async (confirmationId: string) => {
    setConfirmationBusy(true);
    setConfirmationError(null);
    try {
      const res = await confirmPendingChange(confirmationId);
      setActiveConfirmation(null);
      showBanner('success', res.message);
      await refreshWorkspace();
    } catch (err) {
      setConfirmationError(extractErrorMessage(err));
    } finally {
      setConfirmationBusy(false);
    }
  };

  const handleCancelDecision = async (confirmationId: string) => {
    setConfirmationBusy(true);
    setConfirmationError(null);
    try {
      const res = await cancelPendingChange(confirmationId);
      setActiveConfirmation(null);
      showBanner('info', res.message);
      await refreshWorkspace();
    } catch (err) {
      setConfirmationError(extractErrorMessage(err));
    } finally {
      setConfirmationBusy(false);
    }
  };

  // ---------------- Task Draft Handlers ----------------

  const handleTaskFormSubmit = async (payload: TaskDraftInput, taskId?: number) => {
    setMutationDraftBusy(true);
    try {
      const pending = taskId
        ? await requestUpdateTask(taskId, payload)
        : await requestCreateTask(payload);
      setTaskModalOpen(false);
      setEditingTask(null);
      openConfirmation(pending);
    } catch (err) {
      showBanner('error', extractErrorMessage(err));
    } finally {
      setMutationDraftBusy(false);
    }
  };

  const handleCompleteTaskRequest = async (task: Task) => {
    try {
      const pending = await requestCompleteTask(task.id);
      openConfirmation(pending);
    } catch (err) {
      showBanner('error', extractErrorMessage(err));
    }
  };

  const handleChangeTaskStatusRequest = async (task: Task, status: TaskStatus) => {
    if (task.status === status) return;
    try {
      const pending = await requestChangeTaskStatus(task.id, status);
      openConfirmation(pending);
    } catch (err) {
      showBanner('error', extractErrorMessage(err));
    }
  };

  const handleDeleteTaskRequest = async (task: Task) => {
    try {
      const pending = await requestDeleteTask(task.id);
      openConfirmation(pending);
    } catch (err) {
      showBanner('error', extractErrorMessage(err));
    }
  };

  // ---------------- Event Draft Handlers ----------------

  const handleEventFormSubmit = async (
    payload: EventDraftInput,
    eventId?: number,
    isReschedule?: boolean
  ) => {
    setMutationDraftBusy(true);
    try {
      let pending: PendingConfirmation;
      if (eventId && isReschedule) {
        pending = await requestRescheduleEvent(eventId, {
          start_time: payload.start_time,
          end_time: payload.end_time,
          timezone: payload.timezone,
        });
      } else if (eventId) {
        pending = await requestUpdateEvent(eventId, payload);
      } else {
        pending = await requestCreateEvent(payload);
      }
      setEventModalOpen(false);
      setEditingEvent(null);
      setRescheduleOnly(false);
      openConfirmation(pending);
    } catch (err) {
      showBanner('error', extractErrorMessage(err));
    } finally {
      setMutationDraftBusy(false);
    }
  };

  const handleDeleteEventRequest = async (ev: CalendarEvent) => {
    try {
      const pending = await requestDeleteEvent(ev.id);
      openConfirmation(pending);
    } catch (err) {
      showBanner('error', extractErrorMessage(err));
    }
  };

  // ---------------- AI Draft Handler ----------------

  const handleAiDraft = async (prompt: string) => {
    if (!user) return;
    setAiBusy(true);
    setAiError(null);
    try {
      const pending = await requestAiDraft(prompt, user.timezone || 'UTC');
      openConfirmation(pending);
    } catch (err) {
      setAiError(extractErrorMessage(err));
    } finally {
      setAiBusy(false);
    }
  };

  // ---------------- Notification Handlers ----------------

  const handleMarkNotifRead = async (id: number) => {
    try {
      await markNotificationRead(id);
      await refreshWorkspace();
    } catch (err) {
      showBanner('error', extractErrorMessage(err));
    }
  };

  const handleMarkAllNotifsRead = async () => {
    try {
      await markAllNotificationsRead();
      await refreshWorkspace();
    } catch (err) {
      showBanner('error', extractErrorMessage(err));
    }
  };

  const handleDeleteNotif = async (id: number) => {
    try {
      await deleteNotification(id);
      await refreshWorkspace();
    } catch (err) {
      showBanner('error', extractErrorMessage(err));
    }
  };

  // ---------------- Alarm Handlers ----------------

  const handleAlarmFormSubmit = async (payload: AlarmDraftInput, alarmId?: number) => {
    setMutationDraftBusy(true);
    try {
      const pending = alarmId
        ? await requestUpdateAlarm(alarmId, payload)
        : await requestCreateAlarm(payload);
      setAlarmModalOpen(false);
      setEditingAlarm(null);
      setAlarmPrefill(null);
      openConfirmation(pending);
    } catch (err) {
      showBanner('error', extractErrorMessage(err));
    } finally {
      setMutationDraftBusy(false);
    }
  };

  const handleToggleAlarm = async (alarm: TaskAlarm) => {
    try {
      const updated = await toggleAlarmEnabled(alarm.id);
      setAlarms((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      showBanner(
        'info',
        updated.is_enabled
          ? `Alarm "${updated.title}" enabled.`
          : `Alarm "${updated.title}" paused.`
      );
    } catch (err) {
      showBanner('error', extractErrorMessage(err));
    }
  };

  const handleDeleteAlarmRequest = async (alarm: TaskAlarm) => {
    try {
      const pending = await requestDeleteAlarm(alarm.id);
      openConfirmation(pending);
    } catch (err) {
      showBanner('error', extractErrorMessage(err));
    }
  };

  const handleDismissRingingAlarm = async (alarm: RingingAlarm) => {
    setRingingAlarm(null);
    if (alarm.source === 'custom' && alarm.sourceId > 0) {
      try {
        const updated = await acknowledgeAlarm(alarm.sourceId);
        setAlarms((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      } catch {
        // non-blocking cleanup if alarm was deleted
      }
    }
  };

  const handleSnoozeRingingAlarm = (alarm: RingingAlarm, minutes: number) => {
    setRingingAlarm(null);
    snoozedUntilRef.current[alarm.key] = {
      alarm: {
        ...alarm,
        key: `${alarm.key}-snooze-${Date.now()}`,
      },
      untilMs: Date.now() + minutes * 60_000,
    };
    showBanner('info', `Snoozed "${alarm.title}" for ${minutes} minutes.`);
  };

  const handleTestAlarm = (tone: AlarmTone) => {
    unlockAudioOnUserGesture();
    setRingingAlarm({
      key: `test-${Date.now()}`,
      source: 'custom',
      sourceId: 0,
      title: 'Test Day & Time Alarm',
      notes: 'This is how SmartTask alerts you when a task, event, or custom alarm arrives.',
      scheduledAt: new Date().toISOString(),
      tone,
    });
  };

  const handleOpenAlarmForTask = (task: Task) => {
    unlockAudioOnUserGesture();
    setEditingAlarm(null);
    setAlarmPrefill({
      title: `${task.title} Alarm`,
      notes: task.description || `${task.category} · ${task.priority} priority`,
      alarmTimeIso: task.due_date || undefined,
      linkedEntityType: 'task',
      linkedEntityId: task.id,
    });
    setAlarmModalOpen(true);
  };

  const handleOpenAlarmForEvent = (ev: CalendarEvent) => {
    unlockAudioOnUserGesture();
    setEditingAlarm(null);
    setAlarmPrefill({
      title: `${ev.title} Alarm`,
      notes: [ev.location, ev.description].filter(Boolean).join(' · ') || ev.category,
      alarmTimeIso: ev.start_time,
      linkedEntityType: 'event',
      linkedEntityId: ev.id,
    });
    setAlarmModalOpen(true);
  };

  // ---------------- AI Assistant Chat Handlers ----------------

  const handleSendAssistantMessage = async (message: string) => {
    if (!user) return;
    setChatSending(true);
    setChatError(null);
    try {
      const res = await sendAssistantMessage(message, user.timezone || 'UTC');
      setChatMessages((prev) => [...prev, res.user_message, res.assistant_message]);
      if (res.confirmation) {
        const pendingConf = res.confirmation;
        setPendingConfirmations((prev) => [pendingConf, ...prev]);
      }
    } catch (err) {
      setChatError(extractErrorMessage(err));
    } finally {
      setChatSending(false);
    }
  };

  const handleClearAssistantMessages = async () => {
    try {
      await clearAssistantMessages();
      setChatMessages([]);
      setChatError(null);
      showBanner('info', 'AI Assistant conversation cleared.');
    } catch (err) {
      setChatError(extractErrorMessage(err));
    }
  };

  const handleLoadSampleData = async () => {
    try {
      const res = await seedWorkspaceSampleData();
      showBanner('success', res.message);
      await refreshWorkspace();
    } catch (err) {
      showBanner('error', extractErrorMessage(err));
    }
  };

  if (!user) {
    return (
      <>
        <LoveCursor />
        <AuthScreen onAuthenticated={handleAuthenticated} />
      </>
    );
  }

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activePage)?.label || 'Dashboard';

  return (
    <div className="min-h-screen bg-[#fffaf8] text-zinc-900 flex">
      <LoveCursor />
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-rose-200/70 bg-white">
        <div className="flex h-16 items-center gap-3 border-b border-rose-100 px-6">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-rose-500 text-white shadow-xs">
            <CalendarHeart className="h-4 w-4" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-zinc-900 whitespace-nowrap shrink-0">
            SmartTask
          </span>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-gradient-to-r from-orange-50 to-rose-50 text-rose-700 font-semibold'
                    : 'text-zinc-600 hover:bg-rose-50/50 hover:text-zinc-900'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`h-4 w-4 ${isActive ? 'text-rose-500' : 'text-zinc-400'}`}
                  />
                  {item.label}
                </span>
                {item.id === 'notifications' && unreadCount > 0 && (
                  <span className="font-mono-tabular text-xs font-bold text-rose-600">
                    {unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-rose-100 p-4">
          <div className="mb-3 flex items-center gap-3 px-1">
            <SmartImage
              src="/src/assets/images/user_profile_avatar_1797243206512.jpg"
              alt={user.full_name}
              fallbackTitle={user.full_name}
              className="h-9 w-9 shrink-0 rounded-xl object-cover border border-rose-200"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-zinc-900">{user.full_name}</p>
              <p className="truncate text-xs text-zinc-500">{user.email}</p>
            </div>
          </div>
          <p className="mb-2.5 flex items-center gap-1.5 px-1 text-[11px] text-rose-600/80">
            <Heart className="h-3 w-3 fill-rose-500 text-rose-500 shrink-0" />
            <span>Made with care &amp; confirmation</span>
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2 rounded-xl border border-rose-200/80 px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-rose-50/60 whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5 text-zinc-500" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-zinc-950/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-64 flex-col bg-white border-r border-zinc-200">
            <div className="flex h-16 items-center justify-between border-b border-zinc-200 px-5">
              <span className="font-display text-lg font-bold text-zinc-900">SmartTask</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 px-3 py-4">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActivePage(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-3.5 py-2.5 text-sm font-medium ${
                      isActive
                        ? 'bg-orange-50 text-orange-700 font-semibold'
                        : 'text-zinc-600 hover:bg-zinc-100'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </span>
                    {item.id === 'notifications' && unreadCount > 0 && (
                      <span className="font-mono-tabular text-xs font-bold text-orange-600">
                        {unreadCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-zinc-200 p-4">
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-700"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-rose-200/70 bg-white/95 backdrop-blur-xs px-4 sm:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="rounded-lg p-2 text-zinc-600 hover:bg-rose-50 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="truncate text-sm font-semibold text-zinc-900">
              SmartTask / <span className="text-rose-600">{activeNavLabel}</span>
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {pendingConfirmations.length > 0 && (
              <button
                type="button"
                onClick={() => openConfirmation(pendingConfirmations[0])}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 whitespace-nowrap shrink-0"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                Pending ({pendingConfirmations.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setEditingTask(null);
                setTaskModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-600 to-rose-500 px-3.5 py-2 text-xs font-semibold text-white hover:from-orange-700 hover:to-rose-600 whitespace-nowrap shrink-0 shadow-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              New Task
            </button>
          </div>
        </header>

        {/* Banner Feedback */}
        {bannerMessage && (
          <div
            className={`mx-4 mt-4 sm:mx-8 rounded-xl border px-4 py-3 text-sm flex items-center justify-between gap-3 ${
              bannerMessage.kind === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : bannerMessage.kind === 'error'
                ? 'border-red-200 bg-red-50 text-red-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            <span>{bannerMessage.text}</span>
            <button
              type="button"
              onClick={() => setBannerMessage(null)}
              className="text-xs font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Active Page Viewport */}
        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {activePage === 'dashboard' && (
            <DashboardPage
              userName={user.full_name}
              analytics={analytics}
              tasks={tasks}
              events={events}
              pendingConfirmations={pendingConfirmations}
              loading={dataLoading}
              aiBusy={aiBusy}
              aiError={aiError}
              onNavigate={setActivePage}
              onNewTask={() => {
                setEditingTask(null);
                setTaskModalOpen(true);
              }}
              onNewEvent={() => {
                setEditingEvent(null);
                setRescheduleOnly(false);
                setEventDefaultDate(undefined);
                setEventModalOpen(true);
              }}
              onReviewConfirmation={openConfirmation}
              onSubmitAiDraft={handleAiDraft}
              onLoadSampleData={handleLoadSampleData}
            />
          )}

          {(activePage === 'tasks' ||
            activePage === 'upcoming' ||
            activePage === 'completed') && (
            <TasksPage
              mode={
                activePage === 'upcoming'
                  ? 'upcoming'
                  : activePage === 'completed'
                  ? 'completed'
                  : 'all'
              }
              tasks={tasks}
              loading={dataLoading}
              onCreateTask={() => {
                setEditingTask(null);
                setTaskModalOpen(true);
              }}
              onEditTask={(task) => {
                setEditingTask(task);
                setTaskModalOpen(true);
              }}
              onCompleteTask={handleCompleteTaskRequest}
              onChangeTaskStatus={handleChangeTaskStatusRequest}
              onDeleteTask={handleDeleteTaskRequest}
              onSetAlarm={handleOpenAlarmForTask}
            />
          )}

          {activePage === 'calendar' && (
            <CalendarPage
              events={events}
              tasks={tasks}
              googleStatus={googleStatus}
              onCreateEvent={(defaultDate) => {
                setEditingEvent(null);
                setRescheduleOnly(false);
                setEventDefaultDate(defaultDate);
                setEventModalOpen(true);
              }}
              onEditEvent={(ev) => {
                setEditingEvent(ev);
                setRescheduleOnly(false);
                setEventModalOpen(true);
              }}
              onRescheduleEvent={(ev) => {
                setEditingEvent(ev);
                setRescheduleOnly(true);
                setEventModalOpen(true);
              }}
              onDeleteEvent={handleDeleteEventRequest}
              onSetAlarm={handleOpenAlarmForEvent}
              onNavigate={setActivePage}
            />
          )}

          {activePage === 'alarms' && (
            <AlarmsPage
              alarms={alarms}
              tasks={tasks}
              events={events}
              loading={dataLoading}
              soundEnabled={alarmSoundEnabled}
              autoLeadMinutes={autoAlarmLeadMinutes}
              onToggleSound={() => setAlarmSoundEnabled((s) => !s)}
              onChangeAutoLead={setAutoAlarmLeadMinutes}
              onCreateAlarm={() => {
                setEditingAlarm(null);
                setAlarmPrefill(null);
                setAlarmModalOpen(true);
              }}
              onCreateAlarmForItem={(item) => {
                setEditingAlarm(null);
                setAlarmPrefill(item);
                setAlarmModalOpen(true);
              }}
              onEditAlarm={(alarm) => {
                setEditingAlarm(alarm);
                setAlarmPrefill(null);
                setAlarmModalOpen(true);
              }}
              onToggleAlarm={handleToggleAlarm}
              onDeleteAlarm={handleDeleteAlarmRequest}
              onTestAlarm={handleTestAlarm}
            />
          )}

          {activePage === 'assistant' && (
            <AssistantPage
              messages={chatMessages}
              pendingConfirmations={pendingConfirmations}
              sending={chatSending}
              error={chatError}
              onSendMessage={handleSendAssistantMessage}
              onClearChat={handleClearAssistantMessages}
              onReviewConfirmation={openConfirmation}
            />
          )}

          {activePage === 'analytics' && (
            <AnalyticsPage analytics={analytics} loading={dataLoading} />
          )}

          {activePage === 'notifications' && (
            <NotificationsPage
              notifications={notifications}
              unreadCount={unreadCount}
              loading={dataLoading}
              onMarkRead={handleMarkNotifRead}
              onMarkAllRead={handleMarkAllNotifsRead}
              onDelete={handleDeleteNotif}
            />
          )}

          {activePage === 'settings' && (
            <SettingsPage
              user={user}
              googleStatus={googleStatus}
              onUserUpdated={setUser}
              onRefreshGoogleStatus={refreshWorkspace}
              onSeedSampleData={handleLoadSampleData}
            />
          )}
        </main>
      </div>

      {/* Draft Modals */}
      <TaskFormModal
        open={taskModalOpen}
        editingTask={editingTask}
        busy={mutationDraftBusy}
        onClose={() => {
          setTaskModalOpen(false);
          setEditingTask(null);
        }}
        onSubmit={handleTaskFormSubmit}
      />

      <EventFormModal
        open={eventModalOpen}
        editingEvent={editingEvent}
        rescheduleOnly={rescheduleOnly}
        defaultDateStr={eventDefaultDate}
        userTimezone={user.timezone}
        busy={mutationDraftBusy}
        onClose={() => {
          setEventModalOpen(false);
          setEditingEvent(null);
          setRescheduleOnly(false);
        }}
        onSubmit={handleEventFormSubmit}
      />

      <AlarmFormModal
        open={alarmModalOpen}
        editingAlarm={editingAlarm}
        prefill={alarmPrefill}
        busy={mutationDraftBusy}
        onClose={() => {
          setAlarmModalOpen(false);
          setEditingAlarm(null);
          setAlarmPrefill(null);
        }}
        onSubmit={handleAlarmFormSubmit}
      />

      {/* Ringing Alarm Modal */}
      <AlarmRingingModal
        alarm={ringingAlarm}
        soundEnabled={alarmSoundEnabled}
        onDismiss={handleDismissRingingAlarm}
        onSnooze={handleSnoozeRingingAlarm}
        onCompleteTask={(taskId) => {
          const found = tasks.find((t) => t.id === taskId);
          if (found) handleCompleteTaskRequest(found);
        }}
      />

      {/* Mandatory User Confirmation Modal */}
      <ConfirmationModal
        confirmation={activeConfirmation}
        busy={confirmationBusy}
        errorMessage={confirmationError}
        onConfirm={handleConfirmDecision}
        onCancel={handleCancelDecision}
        onDismiss={() => setActiveConfirmation(null)}
      />

      {/* Quick AI Chat Drawer available across other tabs */}
      {activePage !== 'assistant' && (
        <AssistantDrawer
          messages={chatMessages}
          pendingConfirmations={pendingConfirmations}
          sending={chatSending}
          error={chatError}
          onSendMessage={handleSendAssistantMessage}
          onClearChat={handleClearAssistantMessages}
          onReviewConfirmation={openConfirmation}
        />
      )}
    </div>
  );
}
