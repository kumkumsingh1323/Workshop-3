from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from auth import get_current_user
from database import get_db
from models import User
from schemas import (
    EventCreate,
    EventReschedule,
    EventResponse,
    EventUpdate,
    PendingConfirmationResponse,
)
from services.calendar_service import (
    build_proposed_event_create,
    build_proposed_event_reschedule,
    build_proposed_event_update,
    get_owned_event,
    get_upcoming_events,
    list_events_in_range,
    serialize_event,
)
from services.confirmation_service import create_pending_confirmation, serialize_confirmation

router = APIRouter(prefix="/api/events", tags=["Events"])


@router.get("", response_model=list[EventResponse])
def get_events(
    start: Optional[datetime] = Query(default=None),
    end: Optional[datetime] = Query(default=None),
    category: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return list_events_in_range(
        db=db,
        user_id=current_user.id,
        start_dt=start,
        end_dt=end,
        category=category,
    )


@router.get("/upcoming", response_model=list[EventResponse])
def get_upcoming(
    limit: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_upcoming_events(db=db, user_id=current_user.id, limit=limit)


@router.get("/{event_id}", response_model=EventResponse)
def get_event(
    event_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ev = get_owned_event(db, current_user.id, event_id)
    return serialize_event(ev)


@router.post("", response_model=PendingConfirmationResponse, status_code=status.HTTP_202_ACCEPTED)
def request_create_event(
    payload: EventCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    proposed = build_proposed_event_create(payload)
    pending = create_pending_confirmation(
        db=db,
        user_id=current_user.id,
        entity_type="event",
        action="create",
        entity_id=None,
        original_data=None,
        proposed_data=proposed,
        summary=f"Schedule event \"{proposed['title']}\"",
    )
    return serialize_confirmation(pending)


@router.put("/{event_id}", response_model=PendingConfirmationResponse, status_code=status.HTTP_202_ACCEPTED)
def request_update_event(
    event_id: int,
    payload: EventUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ev = get_owned_event(db, current_user.id, event_id)
    orig = serialize_event(ev)
    proposed = build_proposed_event_update(ev, payload)
    pending = create_pending_confirmation(
        db=db,
        user_id=current_user.id,
        entity_type="event",
        action="update",
        entity_id=str(ev.id),
        original_data=orig,
        proposed_data=proposed,
        summary=f"Update event \"{orig['title']}\"",
    )
    return serialize_confirmation(pending)


@router.patch("/{event_id}/reschedule", response_model=PendingConfirmationResponse, status_code=status.HTTP_202_ACCEPTED)
def request_reschedule_event(
    event_id: int,
    payload: EventReschedule,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ev = get_owned_event(db, current_user.id, event_id)
    orig = serialize_event(ev)
    proposed = build_proposed_event_reschedule(ev, payload)
    pending = create_pending_confirmation(
        db=db,
        user_id=current_user.id,
        entity_type="event",
        action="reschedule",
        entity_id=str(ev.id),
        original_data=orig,
        proposed_data=proposed,
        summary=f"Reschedule event \"{orig['title']}\"",
    )
    return serialize_confirmation(pending)


@router.delete("/{event_id}", response_model=PendingConfirmationResponse, status_code=status.HTTP_202_ACCEPTED)
def request_delete_event(
    event_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ev = get_owned_event(db, current_user.id, event_id)
    orig = serialize_event(ev)
    pending = create_pending_confirmation(
        db=db,
        user_id=current_user.id,
        entity_type="event",
        action="delete",
        entity_id=str(ev.id),
        original_data=orig,
        proposed_data={"deleted": True, "id": ev.id, "title": ev.title},
        summary=f"Delete event \"{orig['title']}\"",
    )
    return serialize_confirmation(pending)
