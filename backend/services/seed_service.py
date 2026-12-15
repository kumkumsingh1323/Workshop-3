from datetime import timedelta
from sqlalchemy.orm import Session

from models import ChatMessage, Notification, Task, TaskAlarm, CalendarEvent, User
from utils.date_utils import utcnow


def seed_sample_workspace_for_user(db: Session, user: User) -> dict[str, int]:
    """Populate realistic sample tasks, calendar events, alarms, notifications, and starter chat
    for a user without duplicating items whose titles already exist for that user."""
    now = utcnow()
    today_base = now.replace(hour=14, minute=0, second=0, microsecond=0)
    tz = user.timezone or "UTC"

    existing_task_titles = {
        t[0] for t in db.query(Task.title).filter(Task.user_id == user.id).all()
    }
    existing_event_titles = {
        e[0] for e in db.query(CalendarEvent.title).filter(CalendarEvent.user_id == user.id).all()
    }
    existing_alarm_titles = {
        a[0] for a in db.query(TaskAlarm.title).filter(TaskAlarm.user_id == user.id).all()
    }
    existing_chat_count = (
        db.query(ChatMessage).filter(ChatMessage.user_id == user.id).count()
    )

    sample_tasks = [
        Task(
            user_id=user.id,
            title="Finalize Q4 API Architecture Spec",
            description="Document rate limits, confirmation audit logs, and SQLite indexing strategy.",
            category="Engineering",
            priority="High",
            status="In Progress",
            due_date=now + timedelta(hours=18),
            created_at=now - timedelta(days=3),
            updated_at=now - timedelta(hours=6),
        ),
        Task(
            user_id=user.id,
            title="Review Product Onboarding Flow",
            description="Audit first-run registration and pending confirmation modals with design.",
            category="Product",
            priority="Medium",
            status="To Do",
            due_date=now + timedelta(days=2),
            created_at=now - timedelta(days=2),
            updated_at=now - timedelta(days=2),
        ),
        Task(
            user_id=user.id,
            title="Prepare Quarterly Infrastructure Budget",
            description="Consolidate compute, storage, and observability projections.",
            category="Operations",
            priority="High",
            status="To Do",
            due_date=now - timedelta(days=1),
            created_at=now - timedelta(days=5),
            updated_at=now - timedelta(days=5),
        ),
        Task(
            user_id=user.id,
            title="Send Weekly Client Progress Update",
            description="Share completed milestones and upcoming sprint deliverables.",
            category="Product",
            priority="Medium",
            status="To Do",
            due_date=now + timedelta(hours=6),
            created_at=now - timedelta(days=1),
            updated_at=now - timedelta(hours=4),
        ),
        Task(
            user_id=user.id,
            title="Evening Gratitude & Tomorrow Plan",
            description="Pick top 3 priorities for tomorrow and check morning alarms.",
            category="Personal",
            priority="Low",
            status="To Do",
            due_date=now + timedelta(days=1, hours=4),
            created_at=now - timedelta(days=1),
            updated_at=now - timedelta(days=1),
        ),
        Task(
            user_id=user.id,
            title="Update Design Tokens for Calendar Grid",
            description="Ensure crisp contrast on warm rose-and-orange schedule badges.",
            category="Design",
            priority="Low",
            status="Completed",
            due_date=now - timedelta(days=2),
            completed_at=now - timedelta(days=2),
            created_at=now - timedelta(days=6),
            updated_at=now - timedelta(days=2),
        ),
        Task(
            user_id=user.id,
            title="Automated Integration Test Coverage",
            description="Verify duplicate confirmation prevention and cancellation rollback invariants.",
            category="Engineering",
            priority="High",
            status="Completed",
            due_date=now - timedelta(days=1),
            completed_at=now - timedelta(days=1),
            created_at=now - timedelta(days=4),
            updated_at=now - timedelta(days=1),
        ),
        Task(
            user_id=user.id,
            title="Organize Shared Team Assets Folder",
            description="Archive old sprint screenshots and organize brand icons.",
            category="Operations",
            priority="Medium",
            status="Completed",
            due_date=now - timedelta(days=3),
            completed_at=now - timedelta(days=3),
            created_at=now - timedelta(days=7),
            updated_at=now - timedelta(days=3),
        ),
    ]

    sample_events = [
        CalendarEvent(
            user_id=user.id,
            title="Engineering Architecture Sync",
            description="Review confirmation workflow transaction boundaries and FastAPI schemas.",
            location="Room 4B / Meet",
            category="Meeting",
            priority="High",
            start_time=today_base,
            end_time=today_base + timedelta(hours=1),
            timezone=tz,
            all_day=False,
            created_at=now - timedelta(days=2),
            updated_at=now - timedelta(days=2),
        ),
        CalendarEvent(
            user_id=user.id,
            title="Deep Work: Analytics & Charts",
            description="Focused sprint on weekly and monthly productivity reporting.",
            location="Focus Desk",
            category="Deep Work",
            priority="Medium",
            start_time=today_base + timedelta(days=1, hours=-3),
            end_time=today_base + timedelta(days=1, hours=-1),
            timezone=tz,
            all_day=False,
            created_at=now - timedelta(days=1),
            updated_at=now - timedelta(days=1),
        ),
        CalendarEvent(
            user_id=user.id,
            title="Product Milestone Review",
            description="Stakeholder walkthrough of upcoming deadlines and calendar schedule.",
            location="Main Conference Room",
            category="Review",
            priority="High",
            start_time=today_base + timedelta(days=3),
            end_time=today_base + timedelta(days=3, hours=1),
            timezone=tz,
            all_day=False,
            created_at=now - timedelta(days=1),
            updated_at=now - timedelta(days=1),
        ),
        CalendarEvent(
            user_id=user.id,
            title="Coffee Catch-Up & Design Feedback",
            description="Walk through mobile responsiveness and alarm notification timing.",
            location="Cafe Corner",
            category="Personal",
            priority="Low",
            start_time=today_base + timedelta(days=2, hours=2),
            end_time=today_base + timedelta(days=2, hours=3),
            timezone=tz,
            all_day=False,
            created_at=now - timedelta(days=1),
            updated_at=now - timedelta(days=1),
        ),
    ]

    sample_alarms = [
        TaskAlarm(
            user_id=user.id,
            title="Morning Focus & Hydration Check",
            notes="Start the morning with a clear mind and review top 3 priorities.",
            alarm_time=now.replace(hour=9, minute=0, second=0, microsecond=0) + timedelta(days=1),
            lead_minutes=0,
            repeat_rule="daily",
            tone="warm_chime",
            is_enabled=True,
            linked_entity_type="custom",
            created_at=now,
            updated_at=now,
        ),
        TaskAlarm(
            user_id=user.id,
            title="Weekday Standup Reminder",
            notes="Join team sync 5 minutes early with task status ready.",
            alarm_time=today_base + timedelta(days=1, hours=-4),
            lead_minutes=5,
            repeat_rule="weekdays",
            tone="gentle_bell",
            is_enabled=True,
            linked_entity_type="custom",
            created_at=now,
            updated_at=now,
        ),
        TaskAlarm(
            user_id=user.id,
            title="Evening Wind-Down & Tomorrow Check",
            notes="Review pending tasks and prepare tomorrow's focus list.",
            alarm_time=today_base + timedelta(hours=5),
            lead_minutes=0,
            repeat_rule="daily",
            tone="soft_pulse",
            is_enabled=True,
            linked_entity_type="custom",
            created_at=now,
            updated_at=now,
        ),
    ]

    tasks_added = 0
    for item in sample_tasks:
        if item.title not in existing_task_titles:
            db.add(item)
            tasks_added += 1

    events_added = 0
    for item in sample_events:
        if item.title not in existing_event_titles:
            db.add(item)
            events_added += 1

    alarms_added = 0
    for item in sample_alarms:
        if item.title not in existing_alarm_titles:
            db.add(item)
            alarms_added += 1

    if tasks_added > 0 or events_added > 0:
        db.add(
            Notification(
                user_id=user.id,
                title="Sample Workspace Loaded",
                message=(
                    f"Added {tasks_added} sample tasks, {events_added} events, and "
                    f"{alarms_added} day & time alarms to help you explore SmartTask."
                ),
                type="system",
                is_read=False,
                created_at=now,
            )
        )

    if existing_chat_count == 0:
        db.add(
            ChatMessage(
                user_id=user.id,
                role="user",
                content="Hi SmartTask! What can you help me with today?",
                created_at=now - timedelta(minutes=2),
            )
        )
        db.add(
            ChatMessage(
                user_id=user.id,
                role="assistant",
                content=(
                    f"Hello {user.full_name.split()[0] if user.full_name else 'there'}! "
                    "I've organized your sample tasks, calendar events, and daily alarms. "
                    "Ask me what is due soon, ask me to draft a message reply, or tell me to create a new task or alarm anytime."
                ),
                created_at=now - timedelta(minutes=1),
            )
        )

    db.commit()
    return {
        "tasks_added": tasks_added,
        "events_added": events_added,
        "alarms_added": alarms_added,
    }
