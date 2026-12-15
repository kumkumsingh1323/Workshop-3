from datetime import datetime
from typing import Any, Literal, Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from utils.date_utils import ensure_utc, validate_timezone_name


TaskPriority = Literal["High", "Medium", "Low"]
TaskStatus = Literal["To Do", "In Progress", "Completed"]


def normalize_priority(val: str) -> TaskPriority:
    cleaned = (val or "").strip().lower()
    mapping: dict[str, TaskPriority] = {
        "high": "High",
        "urgent": "High",
        "medium": "Medium",
        "low": "Low",
    }
    if cleaned in mapping:
        return mapping[cleaned]
    raise ValueError("Priority must be High, Medium, or Low.")


def normalize_status(val: str) -> TaskStatus:
    cleaned = (val or "").strip().lower().replace("_", " ")
    mapping: dict[str, TaskStatus] = {
        "to do": "To Do",
        "todo": "To Do",
        "pending": "To Do",
        "in progress": "In Progress",
        "completed": "Completed",
        "done": "Completed",
    }
    if cleaned in mapping:
        return mapping[cleaned]
    raise ValueError("Status must be To Do, In Progress, or Completed.")


# ---------------- User & Auth Schemas ----------------

class UserRegister(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    timezone: str = Field(default="UTC", max_length=64)
    seed_sample: bool = False

    @field_validator("full_name")
    @classmethod
    def clean_name(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Full name must be at least 2 characters.")
        return cleaned

    @field_validator("timezone")
    @classmethod
    def clean_tz(cls, v: str) -> str:
        return validate_timezone_name(v)


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class UserProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    timezone: Optional[str] = Field(default=None, max_length=64)

    @field_validator("timezone")
    @classmethod
    def clean_tz(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return validate_timezone_name(v)


class PasswordChangeRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: EmailStr
    timezone: str
    avatar_url: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    @field_validator("created_at", "updated_at", mode="after")
    @classmethod
    def tz_aware(cls, v: datetime) -> datetime:
        return ensure_utc(v) or v


class AuthTokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserResponse


# ---------------- Task Schemas ----------------

class TaskCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: str = Field(default="", max_length=4000)
    category: str = Field(default="General", min_length=1, max_length=64)
    priority: TaskPriority = "Medium"
    status: TaskStatus = "To Do"
    due_date: Optional[datetime] = None

    @field_validator("title", "category")
    @classmethod
    def strip_text(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned

    @field_validator("priority", mode="before")
    @classmethod
    def parse_priority(cls, v: str) -> TaskPriority:
        return normalize_priority(v)

    @field_validator("status", mode="before")
    @classmethod
    def parse_status(cls, v: str) -> TaskStatus:
        return normalize_status(v)

    @field_validator("due_date", mode="after")
    @classmethod
    def ensure_due_tz(cls, v: Optional[datetime]) -> Optional[datetime]:
        return ensure_utc(v)


class TaskUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    description: Optional[str] = Field(default=None, max_length=4000)
    category: Optional[str] = Field(default=None, min_length=1, max_length=64)
    priority: Optional[TaskPriority] = None
    status: Optional[TaskStatus] = None
    due_date: Optional[datetime] = None

    @field_validator("title", "category")
    @classmethod
    def strip_optional(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned

    @field_validator("priority", mode="before")
    @classmethod
    def parse_priority(cls, v: Optional[str]) -> Optional[TaskPriority]:
        if v is None:
            return None
        return normalize_priority(v)

    @field_validator("status", mode="before")
    @classmethod
    def parse_status(cls, v: Optional[str]) -> Optional[TaskStatus]:
        if v is None:
            return None
        return normalize_status(v)

    @field_validator("due_date", mode="after")
    @classmethod
    def ensure_due_tz(cls, v: Optional[datetime]) -> Optional[datetime]:
        return ensure_utc(v)


class TaskStatusUpdate(BaseModel):
    status: TaskStatus

    @field_validator("status", mode="before")
    @classmethod
    def parse_status(cls, v: str) -> TaskStatus:
        return normalize_status(v)


class TaskResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    title: str
    description: str
    category: str
    priority: str
    status: str
    due_date: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    is_overdue: bool = False

    @field_validator("due_date", "completed_at", "created_at", "updated_at", mode="after")
    @classmethod
    def tz_aware(cls, v: Optional[datetime]) -> Optional[datetime]:
        return ensure_utc(v)


# ---------------- Calendar Event Schemas ----------------

class EventCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: str = Field(default="", max_length=4000)
    location: str = Field(default="", max_length=255)
    category: str = Field(default="Meeting", min_length=1, max_length=64)
    priority: TaskPriority = "Medium"
    start_time: datetime
    end_time: datetime
    timezone: str = Field(default="UTC", max_length=64)
    all_day: bool = False

    @field_validator("title", "category")
    @classmethod
    def clean_required(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned

    @field_validator("priority", mode="before")
    @classmethod
    def parse_priority(cls, v: str) -> TaskPriority:
        return normalize_priority(v)

    @field_validator("timezone")
    @classmethod
    def clean_tz(cls, v: str) -> str:
        return validate_timezone_name(v)

    @field_validator("start_time", "end_time", mode="after")
    @classmethod
    def ensure_tz(cls, v: datetime) -> datetime:
        return ensure_utc(v) or v

    @model_validator(mode="after")
    def check_time_order(self):
        if self.end_time <= self.start_time:
            raise ValueError("end_time must be strictly after start_time.")
        return self


class EventUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    description: Optional[str] = Field(default=None, max_length=4000)
    location: Optional[str] = Field(default=None, max_length=255)
    category: Optional[str] = Field(default=None, min_length=1, max_length=64)
    priority: Optional[TaskPriority] = None
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None
    timezone: Optional[str] = Field(default=None, max_length=64)
    all_day: Optional[bool] = None

    @field_validator("priority", mode="before")
    @classmethod
    def parse_priority(cls, v: Optional[str]) -> Optional[TaskPriority]:
        if v is None:
            return None
        return normalize_priority(v)

    @field_validator("timezone")
    @classmethod
    def clean_tz(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return validate_timezone_name(v)

    @field_validator("start_time", "end_time", mode="after")
    @classmethod
    def ensure_tz(cls, v: Optional[datetime]) -> Optional[datetime]:
        return ensure_utc(v)


class EventReschedule(BaseModel):
    start_time: datetime
    end_time: datetime
    timezone: Optional[str] = Field(default=None, max_length=64)

    @field_validator("timezone")
    @classmethod
    def clean_tz(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return validate_timezone_name(v)

    @field_validator("start_time", "end_time", mode="after")
    @classmethod
    def ensure_tz(cls, v: datetime) -> datetime:
        return ensure_utc(v) or v

    @model_validator(mode="after")
    def check_time_order(self):
        if self.end_time <= self.start_time:
            raise ValueError("end_time must be strictly after start_time.")
        return self


class EventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    title: str
    description: str
    location: str
    category: str
    priority: str
    start_time: datetime
    end_time: datetime
    timezone: str
    all_day: bool
    google_event_id: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    @field_validator("start_time", "end_time", "created_at", "updated_at", mode="after")
    @classmethod
    def tz_aware(cls, v: datetime) -> datetime:
        return ensure_utc(v) or v


# ---------------- Confirmation Schemas ----------------

class PendingConfirmationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    confirmation_id: str
    entity_type: str
    entity_id: Optional[str] = None
    action: str
    status: str
    original_data: Optional[dict[str, Any]] = None
    proposed_data: dict[str, Any]
    summary: str
    expires_at: datetime
    processed_at: Optional[datetime] = None
    created_at: datetime


class ConfirmationDecisionResponse(BaseModel):
    confirmation: PendingConfirmationResponse
    applied: bool
    message: str
    result: Optional[dict[str, Any]] = None


# ---------------- Notification Schemas ----------------

class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    title: str
    message: str
    type: str
    related_entity_type: Optional[str] = None
    related_entity_id: Optional[int] = None
    is_read: bool
    created_at: datetime

    @field_validator("created_at", mode="after")
    @classmethod
    def tz_aware(cls, v: datetime) -> datetime:
        return ensure_utc(v) or v


class NotificationListResponse(BaseModel):
    notifications: list[NotificationResponse]
    unread_count: int


# ---------------- Google Calendar Schemas ----------------

class GoogleCalendarStatusResponse(BaseModel):
    oauth_configured: bool
    connected: bool
    sync_active: bool
    google_email: Optional[str] = None
    message: str


class GoogleEventDraft(BaseModel):
    summary: str = Field(..., min_length=1, max_length=200)
    description: str = Field(default="", max_length=4000)
    location: str = Field(default="", max_length=255)
    start_time: datetime
    end_time: datetime
    timezone: str = Field(default="UTC", max_length=64)

    @field_validator("start_time", "end_time", mode="after")
    @classmethod
    def ensure_tz(cls, v: datetime) -> datetime:
        return ensure_utc(v) or v

    @model_validator(mode="after")
    def check_time_order(self):
        if self.end_time <= self.start_time:
            raise ValueError("end_time must be strictly after start_time.")
        return self


# ---------------- AI Natural Language Draft Schema ----------------

class AIPromptRequest(BaseModel):
    prompt: str = Field(..., min_length=3, max_length=1000)
    timezone: str = Field(default="UTC", max_length=64)


# ---------------- Alarm Schemas ----------------

AlarmRepeatRule = Literal["once", "daily", "weekdays"]
AlarmTone = Literal["warm_chime", "gentle_bell", "soft_pulse"]


class AlarmCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    notes: str = Field(default="", max_length=2000)
    alarm_time: datetime
    lead_minutes: int = Field(default=0, ge=0, le=120)
    repeat_rule: AlarmRepeatRule = "once"
    tone: AlarmTone = "warm_chime"
    is_enabled: bool = True
    linked_entity_type: Optional[Literal["task", "event", "custom"]] = "custom"
    linked_entity_id: Optional[int] = None

    @field_validator("title")
    @classmethod
    def clean_title(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Alarm title cannot be blank.")
        return cleaned

    @field_validator("alarm_time", mode="after")
    @classmethod
    def ensure_alarm_tz(cls, v: datetime) -> datetime:
        return ensure_utc(v) or v


class AlarmUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    notes: Optional[str] = Field(default=None, max_length=2000)
    alarm_time: Optional[datetime] = None
    lead_minutes: Optional[int] = Field(default=None, ge=0, le=120)
    repeat_rule: Optional[AlarmRepeatRule] = None
    tone: Optional[AlarmTone] = None
    is_enabled: Optional[bool] = None

    @field_validator("title")
    @classmethod
    def clean_optional_title(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Alarm title cannot be blank.")
        return cleaned

    @field_validator("alarm_time", mode="after")
    @classmethod
    def ensure_alarm_tz(cls, v: Optional[datetime]) -> Optional[datetime]:
        return ensure_utc(v)


class AlarmResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    title: str
    notes: str
    alarm_time: datetime
    lead_minutes: int
    repeat_rule: str
    tone: str
    is_enabled: bool
    linked_entity_type: Optional[str] = None
    linked_entity_id: Optional[int] = None
    last_triggered_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    @field_validator("alarm_time", "last_triggered_at", "created_at", "updated_at", mode="after")
    @classmethod
    def tz_aware(cls, v: Optional[datetime]) -> Optional[datetime]:
        return ensure_utc(v)


# ---------------- AI Assistant Chat Schemas ----------------

class AssistantActionProposal(BaseModel):
    kind: Literal["task", "event", "alarm"]
    title: str = Field(..., min_length=1, max_length=200)
    description: str = Field(default="", max_length=4000)
    category: str = Field(default="General", max_length=64)
    priority: TaskPriority = "Medium"
    due_date: Optional[datetime] = None
    location: str = Field(default="", max_length=255)
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None
    timezone: str = Field(default="UTC", max_length=64)
    all_day: bool = False
    alarm_time: Optional[datetime] = None
    lead_minutes: int = Field(default=0, ge=0, le=120)
    repeat_rule: AlarmRepeatRule = "once"
    tone: AlarmTone = "warm_chime"

    @field_validator("priority", mode="before")
    @classmethod
    def parse_priority(cls, v: str) -> TaskPriority:
        return normalize_priority(v or "Medium")

    @field_validator("due_date", "start_time", "end_time", "alarm_time", mode="after")
    @classmethod
    def ensure_opt_tz(cls, v: Optional[datetime]) -> Optional[datetime]:
        return ensure_utc(v)


class AssistantExchangeSave(BaseModel):
    user_content: str = Field(..., min_length=1, max_length=4000)
    assistant_content: str = Field(..., min_length=1, max_length=12000)
    action_proposal: Optional[AssistantActionProposal] = None


class ChatMessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    role: str
    content: str
    suggested_confirmation_id: Optional[str] = None
    confirmation: Optional[PendingConfirmationResponse] = None
    created_at: datetime

    @field_validator("created_at", mode="after")
    @classmethod
    def tz_aware(cls, v: datetime) -> datetime:
        return ensure_utc(v) or v


class AssistantExchangeResponse(BaseModel):
    user_message: ChatMessageResponse
    assistant_message: ChatMessageResponse
    confirmation: Optional[PendingConfirmationResponse] = None

