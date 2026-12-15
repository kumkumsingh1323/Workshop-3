import calendar as py_calendar
from datetime import date, datetime, timezone
import os
from typing import Optional
from urllib.parse import urlencode
from fastapi import HTTPException, status
import httpx
from sqlalchemy.orm import Session

from models import CalendarEvent, GoogleCalendarConnection, Task
from schemas import EventCreate, EventReschedule, EventUpdate
from services.task_service import serialize_task
from utils.date_utils import day_bounds_utc, ensure_utc, utcnow, week_bounds_utc


GOOGLE_OAUTH_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v2/userinfo"
GOOGLE_CALENDAR_API_BASE = "https://www.googleapis.com/calendar/v3"
GOOGLE_CALENDAR_SCOPES = [
    "https://www.googleapis.com/auth/calendar.events",
    "https://www.googleapis.com/auth/userinfo.email",
]


def serialize_event(ev: CalendarEvent) -> dict:
    return {
        "id": ev.id,
        "user_id": ev.user_id,
        "title": ev.title,
        "description": ev.description,
        "location": ev.location,
        "category": ev.category,
        "priority": ev.priority,
        "start_time": ensure_utc(ev.start_time).isoformat(),
        "end_time": ensure_utc(ev.end_time).isoformat(),
        "timezone": ev.timezone,
        "all_day": ev.all_day,
        "google_event_id": ev.google_event_id,
        "created_at": ensure_utc(ev.created_at).isoformat() if ev.created_at else None,
        "updated_at": ensure_utc(ev.updated_at).isoformat() if ev.updated_at else None,
    }


def get_owned_event(db: Session, user_id: int, event_id: int) -> CalendarEvent:
    ev = db.query(CalendarEvent).filter(CalendarEvent.id == event_id).first()
    if ev is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Calendar event not found.")
    if ev.user_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this calendar event.",
        )
    return ev


def build_proposed_event_create(payload: EventCreate) -> dict:
    return {
        "title": payload.title,
        "description": payload.description,
        "location": payload.location,
        "category": payload.category,
        "priority": payload.priority,
        "start_time": payload.start_time.isoformat(),
        "end_time": payload.end_time.isoformat(),
        "timezone": payload.timezone,
        "all_day": payload.all_day,
    }


def build_proposed_event_update(existing: CalendarEvent, payload: EventUpdate) -> dict:
    orig = serialize_event(existing)
    updates = payload.model_dump(exclude_unset=True)

    new_start = updates.get("start_time") or ensure_utc(existing.start_time)
    new_end = updates.get("end_time") or ensure_utc(existing.end_time)
    if new_end <= new_start:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="end_time must be strictly after start_time.",
        )

    return {
        "title": updates.get("title", orig["title"]),
        "description": updates.get("description", orig["description"]),
        "location": updates.get("location", orig["location"]),
        "category": updates.get("category", orig["category"]),
        "priority": updates.get("priority", orig["priority"]),
        "start_time": new_start.isoformat(),
        "end_time": new_end.isoformat(),
        "timezone": updates.get("timezone", orig["timezone"]),
        "all_day": updates.get("all_day", orig["all_day"]),
    }


def build_proposed_event_reschedule(existing: CalendarEvent, payload: EventReschedule) -> dict:
    orig = serialize_event(existing)
    return {
        **orig,
        "start_time": payload.start_time.isoformat(),
        "end_time": payload.end_time.isoformat(),
        "timezone": payload.timezone or orig["timezone"],
    }


def list_events_in_range(
    db: Session,
    user_id: int,
    start_dt: Optional[datetime] = None,
    end_dt: Optional[datetime] = None,
    category: Optional[str] = None,
) -> list[dict]:
    query = db.query(CalendarEvent).filter(CalendarEvent.user_id == user_id)
    if start_dt is not None:
        query = query.filter(CalendarEvent.end_time >= ensure_utc(start_dt))
    if end_dt is not None:
        query = query.filter(CalendarEvent.start_time <= ensure_utc(end_dt))
    if category and category.strip() and category.lower() != "all":
        query = query.filter(CalendarEvent.category.ilike(category.strip()))

    events = query.order_by(CalendarEvent.start_time.asc()).all()
    return [serialize_event(ev) for ev in events]


def get_upcoming_events(db: Session, user_id: int, limit: int = 20) -> list[dict]:
    now = utcnow()
    events = (
        db.query(CalendarEvent)
        .filter(CalendarEvent.user_id == user_id, CalendarEvent.end_time >= now)
        .order_by(CalendarEvent.start_time.asc())
        .limit(limit)
        .all()
    )
    return [serialize_event(ev) for ev in events]


def get_monthly_events(db: Session, user_id: int, year: int, month: int) -> dict:
    if month < 1 or month > 12:
        raise HTTPException(status_code=422, detail="Month must be between 1 and 12.")
    last_day = py_calendar.monthrange(year, month)[1]
    start_dt = datetime(year, month, 1, 0, 0, 0, tzinfo=timezone.utc)
    end_dt = datetime(year, month, last_day, 23, 59, 59, tzinfo=timezone.utc)
    events = list_events_in_range(db, user_id, start_dt, end_dt)
    return {
        "year": year,
        "month": month,
        "start": start_dt.isoformat(),
        "end": end_dt.isoformat(),
        "events": events,
    }


def get_weekly_events(db: Session, user_id: int, target_date: date) -> dict:
    week_start_date, week_end_date, start_dt, end_dt = week_bounds_utc(target_date)
    events = list_events_in_range(db, user_id, start_dt, end_dt)
    return {
        "week_start": week_start_date.isoformat(),
        "week_end": week_end_date.isoformat(),
        "events": events,
    }


def get_daily_agenda(db: Session, user_id: int, target_date: date) -> dict:
    start_dt, end_dt = day_bounds_utc(target_date)
    events = list_events_in_range(db, user_id, start_dt, end_dt)

    due_tasks = (
        db.query(Task)
        .filter(
            Task.user_id == user_id,
            Task.due_date >= start_dt,
            Task.due_date <= end_dt,
        )
        .order_by(Task.due_date.asc())
        .all()
    )

    return {
        "date": target_date.isoformat(),
        "events": events,
        "tasks_due": [serialize_task(t) for t in due_tasks],
    }


# ---------------- Optional Google Calendar OAuth Integration ----------------

def is_google_oauth_configured() -> bool:
    client_id = os.getenv("GOOGLE_CLIENT_ID", "").strip()
    client_secret = os.getenv("GOOGLE_CLIENT_SECRET", "").strip()
    return bool(client_id and client_secret)


def get_google_status(db: Session, user_id: int) -> dict:
    configured = is_google_oauth_configured()
    conn = (
        db.query(GoogleCalendarConnection)
        .filter(GoogleCalendarConnection.user_id == user_id)
        .first()
    )

    if not configured:
        return {
            "oauth_configured": False,
            "connected": False,
            "sync_active": False,
            "google_email": None,
            "message": "Google Calendar OAuth credentials are not configured on the server. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env to enable connecting your Google account.",
        }

    if conn and conn.is_connected and conn.access_token:
        return {
            "oauth_configured": True,
            "connected": True,
            "sync_active": True,
            "google_email": conn.google_email,
            "message": f"Connected to Google Calendar ({conn.google_email or 'Google Account'}). External modifications still require your explicit confirmation.",
        }

    return {
        "oauth_configured": True,
        "connected": False,
        "sync_active": False,
        "google_email": None,
        "message": "OAuth credentials are configured. Connect your Google account to sync Google Calendar events.",
    }


def build_google_auth_url(state: str) -> str:
    if not is_google_oauth_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google Calendar OAuth is not configured on the server.",
        )
    params = {
        "client_id": os.getenv("GOOGLE_CLIENT_ID", "").strip(),
        "redirect_uri": os.getenv(
            "GOOGLE_REDIRECT_URI",
            "http://localhost:3000/api/calendar/google/callback",
        ).strip(),
        "response_type": "code",
        "scope": " ".join(GOOGLE_CALENDAR_SCOPES),
        "access_type": "offline",
        "prompt": "consent",
        "state": state,
    }
    return f"{GOOGLE_OAUTH_AUTH_URL}?{urlencode(params)}"


async def exchange_google_code(db: Session, user_id: int, code: str) -> GoogleCalendarConnection:
    if not is_google_oauth_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google Calendar OAuth is not configured on the server.",
        )

    async with httpx.AsyncClient(timeout=15.0) as client:
        token_res = await client.post(
            GOOGLE_OAUTH_TOKEN_URL,
            data={
                "code": code,
                "client_id": os.getenv("GOOGLE_CLIENT_ID", "").strip(),
                "client_secret": os.getenv("GOOGLE_CLIENT_SECRET", "").strip(),
                "redirect_uri": os.getenv(
                    "GOOGLE_REDIRECT_URI",
                    "http://localhost:3000/api/calendar/google/callback",
                ).strip(),
                "grant_type": "authorization_code",
            },
        )
        if token_res.status_code != 200:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Failed to exchange Google OAuth authorization code.",
            )
        token_data = token_res.json()
        access_token = token_data.get("access_token")
        refresh_token = token_data.get("refresh_token")
        expires_in = int(token_data.get("expires_in", 3600))
        scope = token_data.get("scope", "")

        profile_res = await client.get(
            GOOGLE_USERINFO_URL,
            headers={"Authorization": f"Bearer {access_token}"},
        )
        google_email = None
        if profile_res.status_code == 200:
            google_email = profile_res.json().get("email")

    conn = (
        db.query(GoogleCalendarConnection)
        .filter(GoogleCalendarConnection.user_id == user_id)
        .first()
    )
    if conn is None:
        conn = GoogleCalendarConnection(user_id=user_id)
        db.add(conn)

    conn.access_token = access_token
    if refresh_token:
        conn.refresh_token = refresh_token
    conn.token_expires_at = utcnow() + timedelta(seconds=expires_in) if False else utcnow()
    from datetime import timedelta as _td
    conn.token_expires_at = utcnow() + _td(seconds=expires_in)
    conn.scope = scope
    conn.google_email = google_email
    conn.is_connected = True
    db.commit()
    db.refresh(conn)
    return conn


def get_active_google_token(db: Session, user_id: int) -> str:
    if not is_google_oauth_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google Calendar OAuth credentials are not configured.",
        )
    conn = (
        db.query(GoogleCalendarConnection)
        .filter(GoogleCalendarConnection.user_id == user_id)
        .first()
    )
    if conn is None or not conn.is_connected or not conn.access_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google Calendar account is not connected.",
        )
    return conn.access_token


def fetch_google_events_sync(access_token: str, time_min: Optional[str] = None, time_max: Optional[str] = None) -> list[dict]:
    params: dict[str, str] = {"singleEvents": "true", "orderBy": "startTime", "maxResults": "50"}
    if time_min:
        params["timeMin"] = time_min
    if time_max:
        params["timeMax"] = time_max
    with httpx.Client(timeout=15.0) as client:
        res = client.get(
            f"{GOOGLE_CALENDAR_API_BASE}/calendars/primary/events",
            headers={"Authorization": f"Bearer {access_token}"},
            params=params,
        )
        if res.status_code != 200:
            raise HTTPException(
                status_code=res.status_code,
                detail="Failed to fetch events from Google Calendar.",
            )
        return res.json().get("items", [])


def fetch_google_event_by_id_sync(access_token: str, event_id: str) -> dict:
    with httpx.Client(timeout=15.0) as client:
        res = client.get(
            f"{GOOGLE_CALENDAR_API_BASE}/calendars/primary/events/{event_id}",
            headers={"Authorization": f"Bearer {access_token}"},
        )
        if res.status_code == 404:
            raise HTTPException(status_code=404, detail="Google Calendar event not found.")
        if res.status_code != 200:
            raise HTTPException(
                status_code=res.status_code,
                detail="Failed to retrieve Google Calendar event.",
            )
        return res.json()


def apply_google_event_mutation_sync(
    access_token: str,
    action: str,
    event_id: Optional[str],
    proposed_data: dict,
) -> dict:
    with httpx.Client(timeout=15.0) as client:
        if action == "create":
            payload = {
                "summary": proposed_data["summary"],
                "description": proposed_data.get("description", ""),
                "location": proposed_data.get("location", ""),
                "start": {
                    "dateTime": proposed_data["start_time"],
                    "timeZone": proposed_data.get("timezone", "UTC"),
                },
                "end": {
                    "dateTime": proposed_data["end_time"],
                    "timeZone": proposed_data.get("timezone", "UTC"),
                },
            }
            res = client.post(
                f"{GOOGLE_CALENDAR_API_BASE}/calendars/primary/events",
                headers={"Authorization": f"Bearer {access_token}"},
                json=payload,
            )
            if res.status_code not in (200, 201):
                raise HTTPException(status_code=res.status_code, detail="Failed to create Google Calendar event.")
            return res.json()

        if action == "update":
            if not event_id:
                raise HTTPException(status_code=400, detail="Missing Google event ID.")
            payload = {
                "summary": proposed_data["summary"],
                "description": proposed_data.get("description", ""),
                "location": proposed_data.get("location", ""),
                "start": {
                    "dateTime": proposed_data["start_time"],
                    "timeZone": proposed_data.get("timezone", "UTC"),
                },
                "end": {
                    "dateTime": proposed_data["end_time"],
                    "timeZone": proposed_data.get("timezone", "UTC"),
                },
            }
            res = client.put(
                f"{GOOGLE_CALENDAR_API_BASE}/calendars/primary/events/{event_id}",
                headers={"Authorization": f"Bearer {access_token}"},
                json=payload,
            )
            if res.status_code != 200:
                raise HTTPException(status_code=res.status_code, detail="Failed to update Google Calendar event.")
            return res.json()

        if action == "delete":
            if not event_id:
                raise HTTPException(status_code=400, detail="Missing Google event ID.")
            res = client.delete(
                f"{GOOGLE_CALENDAR_API_BASE}/calendars/primary/events/{event_id}",
                headers={"Authorization": f"Bearer {access_token}"},
            )
            if res.status_code not in (200, 204):
                raise HTTPException(status_code=res.status_code, detail="Failed to delete Google Calendar event.")
            return {"deleted": True, "id": event_id}

    raise HTTPException(status_code=400, detail=f"Unsupported Google Calendar action: {action}")
