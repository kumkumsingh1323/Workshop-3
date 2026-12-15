from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import relationship
from database import Base
from utils.date_utils import ensure_utc, utcnow


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    timezone = Column(String(64), default="UTC", nullable=False)
    avatar_url = Column(String(500), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    tasks = relationship("Task", back_populates="owner", cascade="all, delete-orphan")
    events = relationship("CalendarEvent", back_populates="owner", cascade="all, delete-orphan")
    alarms = relationship("TaskAlarm", back_populates="owner", cascade="all, delete-orphan")
    chat_messages = relationship("ChatMessage", back_populates="owner", cascade="all, delete-orphan")
    notifications = relationship("Notification", back_populates="owner", cascade="all, delete-orphan")
    confirmations = relationship("PendingConfirmation", back_populates="owner", cascade="all, delete-orphan")
    google_connection = relationship(
        "GoogleCalendarConnection",
        back_populates="owner",
        uselist=False,
        cascade="all, delete-orphan",
    )


class RevokedToken(Base):
    __tablename__ = "revoked_tokens"

    id = Column(Integer, primary_key=True, index=True)
    jti = Column(String(64), unique=True, index=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    revoked_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class Task(Base):
    __tablename__ = "tasks"
    __table_args__ = (
        Index("ix_tasks_user_status", "user_id", "status"),
        Index("ix_tasks_user_due", "user_id", "due_date"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    description = Column(Text, default="", nullable=False)
    category = Column(String(64), default="General", nullable=False, index=True)
    priority = Column(String(20), default="Medium", nullable=False, index=True)  # High | Medium | Low
    status = Column(String(20), default="To Do", nullable=False, index=True)      # To Do | In Progress | Completed
    due_date = Column(DateTime(timezone=True), nullable=True, index=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    owner = relationship("User", back_populates="tasks")


class CalendarEvent(Base):
    __tablename__ = "calendar_events"
    __table_args__ = (
        Index("ix_events_user_start", "user_id", "start_time"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    description = Column(Text, default="", nullable=False)
    location = Column(String(255), default="", nullable=False)
    category = Column(String(64), default="Meeting", nullable=False)
    priority = Column(String(20), default="Medium", nullable=False)  # High | Medium | Low
    start_time = Column(DateTime(timezone=True), nullable=False, index=True)
    end_time = Column(DateTime(timezone=True), nullable=False, index=True)
    timezone = Column(String(64), default="UTC", nullable=False)
    all_day = Column(Boolean, default=False, nullable=False)
    google_event_id = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    owner = relationship("User", back_populates="events")


class PendingConfirmation(Base):
    __tablename__ = "pending_confirmations"
    __table_args__ = (
        Index("ix_confirmations_user_status", "user_id", "status"),
    )

    id = Column(String(36), primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    entity_type = Column(String(32), nullable=False)  # task | event | google_event
    entity_id = Column(String(128), nullable=True)
    action = Column(String(32), nullable=False)       # create | update | complete | status_change | reschedule | delete
    status = Column(String(20), default="pending", nullable=False, index=True)  # pending | confirmed | cancelled | expired
    original_data = Column(JSON, nullable=True)
    proposed_data = Column(JSON, nullable=False)
    summary = Column(String(500), nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    processed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    owner = relationship("User", back_populates="confirmations")


class Notification(Base):
    __tablename__ = "notifications"
    __table_args__ = (
        Index("ix_notifications_user_read", "user_id", "is_read"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    message = Column(Text, nullable=False)
    type = Column(String(32), nullable=False)  # overdue | upcoming_deadline | event_reminder | confirmation | system
    related_entity_type = Column(String(32), nullable=True)
    related_entity_id = Column(Integer, nullable=True)
    dedupe_key = Column(String(128), nullable=True, index=True)
    is_read = Column(Boolean, default=False, nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    owner = relationship("User", back_populates="notifications")


class GoogleCalendarConnection(Base):
    __tablename__ = "google_calendar_connections"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    google_email = Column(String(255), nullable=True)
    access_token = Column(Text, nullable=True)
    refresh_token = Column(Text, nullable=True)
    token_expires_at = Column(DateTime(timezone=True), nullable=True)
    scope = Column(Text, nullable=True)
    is_connected = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    owner = relationship("User", back_populates="google_connection")


class TaskAlarm(Base):
    __tablename__ = "alarms"
    __table_args__ = (
        Index("ix_alarms_user_time", "user_id", "alarm_time"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    notes = Column(Text, default="", nullable=False)
    alarm_time = Column(DateTime(timezone=True), nullable=False, index=True)
    lead_minutes = Column(Integer, default=0, nullable=False)  # 0 | 5 | 15 | 30
    repeat_rule = Column(String(24), default="once", nullable=False)  # once | daily | weekdays
    tone = Column(String(32), default="warm_chime", nullable=False)  # warm_chime | gentle_bell | soft_pulse
    is_enabled = Column(Boolean, default=True, nullable=False)
    linked_entity_type = Column(String(24), nullable=True)  # task | event | custom
    linked_entity_id = Column(Integer, nullable=True)
    last_triggered_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    owner = relationship("User", back_populates="alarms")


class ChatMessage(Base):
    __tablename__ = "chat_messages"
    __table_args__ = (
        Index("ix_chat_messages_user_created", "user_id", "created_at"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    role = Column(String(20), nullable=False)  # user | assistant
    content = Column(Text, nullable=False)
    suggested_confirmation_id = Column(String(36), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    owner = relationship("User", back_populates="chat_messages")


__all__ = [
    "CalendarEvent",
    "ChatMessage",
    "GoogleCalendarConnection",
    "Notification",
    "PendingConfirmation",
    "RevokedToken",
    "Task",
    "TaskAlarm",
    "User",
    "ensure_utc",
    "utcnow",
]
