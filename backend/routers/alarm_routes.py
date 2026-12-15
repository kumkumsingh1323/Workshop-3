from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from auth import get_current_user
from database import get_db
from models import User
from schemas import (
    AlarmCreate,
    AlarmResponse,
    AlarmUpdate,
    PendingConfirmationResponse,
)
from services.alarm_service import (
    build_proposed_alarm_create,
    build_proposed_alarm_update,
    get_owned_alarm,
    list_alarms,
    serialize_alarm,
)
from services.confirmation_service import create_pending_confirmation, serialize_confirmation
from utils.date_utils import utcnow

router = APIRouter(prefix="/api/alarms", tags=["Alarms"])


@router.get("", response_model=list[AlarmResponse])
def get_alarms(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return list_alarms(db=db, user_id=current_user.id)


@router.post("", response_model=PendingConfirmationResponse, status_code=status.HTTP_202_ACCEPTED)
def request_create_alarm(
    payload: AlarmCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    proposed = build_proposed_alarm_create(payload)
    pending = create_pending_confirmation(
        db=db,
        user_id=current_user.id,
        entity_type="alarm",
        action="create",
        entity_id=None,
        original_data=None,
        proposed_data=proposed,
        summary=f"Set alarm \"{proposed['title']}\"",
    )
    return serialize_confirmation(pending)


@router.put("/{alarm_id}", response_model=PendingConfirmationResponse, status_code=status.HTTP_202_ACCEPTED)
def request_update_alarm(
    alarm_id: int,
    payload: AlarmUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    alarm = get_owned_alarm(db, current_user.id, alarm_id)
    orig = serialize_alarm(alarm)
    proposed = build_proposed_alarm_update(alarm, payload)
    pending = create_pending_confirmation(
        db=db,
        user_id=current_user.id,
        entity_type="alarm",
        action="update",
        entity_id=str(alarm.id),
        original_data=orig,
        proposed_data=proposed,
        summary=f"Update alarm \"{orig['title']}\"",
    )
    return serialize_confirmation(pending)


@router.delete("/{alarm_id}", response_model=PendingConfirmationResponse, status_code=status.HTTP_202_ACCEPTED)
def request_delete_alarm(
    alarm_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    alarm = get_owned_alarm(db, current_user.id, alarm_id)
    orig = serialize_alarm(alarm)
    pending = create_pending_confirmation(
        db=db,
        user_id=current_user.id,
        entity_type="alarm",
        action="delete",
        entity_id=str(alarm.id),
        original_data=orig,
        proposed_data={"deleted": True, "id": alarm.id, "title": alarm.title},
        summary=f"Delete alarm \"{orig['title']}\"",
    )
    return serialize_confirmation(pending)


@router.patch("/{alarm_id}/toggle", response_model=AlarmResponse)
def toggle_alarm(
    alarm_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    alarm = get_owned_alarm(db, current_user.id, alarm_id)
    alarm.is_enabled = not alarm.is_enabled
    alarm.updated_at = utcnow()
    db.commit()
    db.refresh(alarm)
    return serialize_alarm(alarm)


@router.post("/{alarm_id}/ack", response_model=AlarmResponse)
def acknowledge_alarm(
    alarm_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    alarm = get_owned_alarm(db, current_user.id, alarm_id)
    now = utcnow()
    alarm.last_triggered_at = now
    if alarm.repeat_rule == "once":
        alarm.is_enabled = False
    alarm.updated_at = now
    db.commit()
    db.refresh(alarm)
    return serialize_alarm(alarm)
