from datetime import date, datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
import jwt
from sqlalchemy.orm import Session

from auth import get_current_user
from database import get_db
from models import GoogleCalendarConnection, User
from schemas import GoogleCalendarStatusResponse, GoogleEventDraft, PendingConfirmationResponse
from services.calendar_service import (
    build_google_auth_url,
    exchange_google_code,
    fetch_google_event_by_id_sync,
    fetch_google_events_sync,
    get_active_google_token,
    get_daily_agenda,
    get_google_status,
    get_monthly_events,
    get_upcoming_events,
    get_weekly_events,
    list_events_in_range,
)
from services.confirmation_service import create_pending_confirmation, serialize_confirmation
from utils.date_utils import utcnow
from utils.security import get_jwt_secret

router = APIRouter(prefix="/api/calendar", tags=["Calendar & Google Sync"])


@router.get("/month")
def monthly_events(
    year: int = Query(..., ge=2000, le=2100),
    month: int = Query(..., ge=1, le=12),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_monthly_events(db=db, user_id=current_user.id, year=year, month=month)


@router.get("/week")
def weekly_events(
    target_date: date = Query(..., alias="date"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_weekly_events(db=db, user_id=current_user.id, target_date=target_date)


@router.get("/day")
def daily_agenda(
    target_date: date = Query(..., alias="date"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_daily_agenda(db=db, user_id=current_user.id, target_date=target_date)


@router.get("/upcoming")
def upcoming_calendar_events(
    limit: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return {"events": get_upcoming_events(db=db, user_id=current_user.id, limit=limit)}


@router.get("/range")
def range_events(
    start: datetime = Query(...),
    end: datetime = Query(...),
    category: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if end <= start:
        raise HTTPException(status_code=422, detail="end must be strictly after start.")
    events = list_events_in_range(
        db=db,
        user_id=current_user.id,
        start_dt=start,
        end_dt=end,
        category=category,
    )
    return {
        "start": start.isoformat(),
        "end": end.isoformat(),
        "events": events,
    }


# ---------------- Optional Google Calendar Integration ----------------

@router.get("/google/status", response_model=GoogleCalendarStatusResponse)
def google_calendar_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_google_status(db=db, user_id=current_user.id)


@router.get("/google/auth-url")
def google_calendar_auth_url(current_user: User = Depends(get_current_user)):
    state_token = jwt.encode(
        {"sub": str(current_user.id), "purpose": "google_oauth"},
        get_jwt_secret(),
        algorithm="HS256",
    )
    url = build_google_auth_url(state=state_token)
    return {"auth_url": url}


@router.get("/google/callback")
async def google_calendar_callback(
    code: str = Query(...),
    state: str = Query(...),
    db: Session = Depends(get_db),
):
    try:
        decoded = jwt.decode(state, get_jwt_secret(), algorithms=["HS256"])
        if decoded.get("purpose") != "google_oauth":
            raise ValueError("Invalid OAuth state purpose")
        user_id = int(decoded["sub"])
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid or expired Google OAuth state.")

    conn = await exchange_google_code(db=db, user_id=user_id, code=code)
    return {
        "connected": True,
        "google_email": conn.google_email,
        "message": "Google Calendar account connected. Return to SmartTask Settings to view status.",
    }


@router.post("/google/disconnect")
def disconnect_google_calendar(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conn = (
        db.query(GoogleCalendarConnection)
        .filter(GoogleCalendarConnection.user_id == current_user.id)
        .first()
    )
    if conn:
        conn.access_token = None
        conn.refresh_token = None
        conn.is_connected = False
        conn.updated_at = utcnow()
        db.commit()
    return {"connected": False, "message": "Google Calendar disconnected."}


@router.get("/google/events")
def list_google_calendar_events(
    time_min: Optional[str] = Query(default=None),
    time_max: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    token = get_active_google_token(db, current_user.id)
    items = fetch_google_events_sync(token, time_min=time_min, time_max=time_max)
    return {"events": items}


@router.post("/google/events", response_model=PendingConfirmationResponse, status_code=status.HTTP_202_ACCEPTED)
def request_create_google_event(
    payload: GoogleEventDraft,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    get_active_google_token(db, current_user.id)
    proposed = {
        "summary": payload.summary,
        "description": payload.description,
        "location": payload.location,
        "start_time": payload.start_time.isoformat(),
        "end_time": payload.end_time.isoformat(),
        "timezone": payload.timezone,
    }
    pending = create_pending_confirmation(
        db=db,
        user_id=current_user.id,
        entity_type="google_event",
        action="create",
        entity_id=None,
        original_data=None,
        proposed_data=proposed,
        summary=f"Create Google Calendar event \"{payload.summary}\"",
    )
    return serialize_confirmation(pending)


@router.put("/google/events/{google_event_id}", response_model=PendingConfirmationResponse, status_code=status.HTTP_202_ACCEPTED)
def request_update_google_event(
    google_event_id: str,
    payload: GoogleEventDraft,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    token = get_active_google_token(db, current_user.id)
    orig = fetch_google_event_by_id_sync(token, google_event_id)
    proposed = {
        "summary": payload.summary,
        "description": payload.description,
        "location": payload.location,
        "start_time": payload.start_time.isoformat(),
        "end_time": payload.end_time.isoformat(),
        "timezone": payload.timezone,
    }
    pending = create_pending_confirmation(
        db=db,
        user_id=current_user.id,
        entity_type="google_event",
        action="update",
        entity_id=google_event_id,
        original_data=orig,
        proposed_data=proposed,
        summary=f"Update Google Calendar event \"{orig.get('summary', google_event_id)}\"",
    )
    return serialize_confirmation(pending)


@router.delete("/google/events/{google_event_id}", response_model=PendingConfirmationResponse, status_code=status.HTTP_202_ACCEPTED)
def request_delete_google_event(
    google_event_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    token = get_active_google_token(db, current_user.id)
    orig = fetch_google_event_by_id_sync(token, google_event_id)
    pending = create_pending_confirmation(
        db=db,
        user_id=current_user.id,
        entity_type="google_event",
        action="delete",
        entity_id=google_event_id,
        original_data=orig,
        proposed_data={"deleted": True, "google_event_id": google_event_id},
        summary=f"Delete Google Calendar event \"{orig.get('summary', google_event_id)}\"",
    )
    return serialize_confirmation(pending)
