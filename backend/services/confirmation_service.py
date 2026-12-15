from datetime import datetime, timedelta
import os
from typing import Any, Optional
import uuid
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from models import CalendarEvent, Notification, PendingConfirmation, Task, TaskAlarm
from services.alarm_service import serialize_alarm
from services.calendar_service import (
    apply_google_event_mutation_sync,
    get_active_google_token,
    serialize_event,
)
from services.task_service import serialize_task
from utils.date_utils import ensure_utc, parse_iso_datetime, utcnow


CONFIRMATION_EXPIRE_MINUTES = int(os.getenv("CONFIRMATION_EXPIRE_MINUTES", "15"))


def serialize_confirmation(pending: PendingConfirmation) -> dict:
    return {
        "confirmation_id": pending.id,
        "entity_type": pending.entity_type,
        "entity_id": pending.entity_id,
        "action": pending.action,
        "status": pending.status,
        "original_data": pending.original_data,
        "proposed_data": pending.proposed_data,
        "summary": pending.summary,
        "expires_at": ensure_utc(pending.expires_at).isoformat(),
        "processed_at": ensure_utc(pending.processed_at).isoformat() if pending.processed_at else None,
        "created_at": ensure_utc(pending.created_at).isoformat(),
    }


def create_pending_confirmation(
    db: Session,
    user_id: int,
    entity_type: str,
    action: str,
    proposed_data: dict[str, Any],
    summary: str,
    entity_id: Optional[str] = None,
    original_data: Optional[dict[str, Any]] = None,
    expire_minutes: Optional[int] = None,
) -> PendingConfirmation:
    now = utcnow()
    ttl = expire_minutes if expire_minutes is not None else CONFIRMATION_EXPIRE_MINUTES
    pending = PendingConfirmation(
        id=str(uuid.uuid4()),
        user_id=user_id,
        entity_type=entity_type,
        entity_id=entity_id,
        action=action,
        status="pending",
        original_data=original_data,
        proposed_data=proposed_data,
        summary=summary,
        expires_at=now + timedelta(minutes=ttl),
        created_at=now,
    )
    db.add(pending)
    db.commit()
    db.refresh(pending)
    return pending


def list_user_confirmations(
    db: Session,
    user_id: int,
    status_filter: Optional[str] = None,
) -> list[dict]:
    now = utcnow()
    query = db.query(PendingConfirmation).filter(PendingConfirmation.user_id == user_id)
    if status_filter and status_filter != "all":
        query = query.filter(PendingConfirmation.status == status_filter)
    items = query.order_by(PendingConfirmation.created_at.desc()).limit(50).all()

    dirty = False
    for item in items:
        if item.status == "pending" and ensure_utc(item.expires_at) < now:
            item.status = "expired"
            item.processed_at = now
            dirty = True
    if dirty:
        db.commit()

    return [serialize_confirmation(i) for i in items]


def get_owned_confirmation(db: Session, user_id: int, confirmation_id: str) -> PendingConfirmation:
    pending = (
        db.query(PendingConfirmation)
        .filter(PendingConfirmation.id == confirmation_id)
        .first()
    )
    if pending is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pending confirmation request not found.",
        )
    if pending.user_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to act on this confirmation request.",
        )
    return pending


def confirm_pending_change(db: Session, user_id: int, confirmation_id: str) -> dict:
    pending = get_owned_confirmation(db, user_id, confirmation_id)
    now = utcnow()

    if pending.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Confirmation request has already been processed (status: {pending.status}).",
        )

    if ensure_utc(pending.expires_at) < now:
        pending.status = "expired"
        pending.processed_at = now
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="Confirmation request has expired. Please submit the change again.",
        )

    # Atomic claim to prevent duplicate execution
    updated_rows = (
        db.query(PendingConfirmation)
        .filter(
            PendingConfirmation.id == confirmation_id,
            PendingConfirmation.user_id == user_id,
            PendingConfirmation.status == "pending",
        )
        .update({"status": "processing"}, synchronize_session=False)
    )
    if updated_rows != 1:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Confirmation request has already been processed.",
        )

    try:
        pending = (
            db.query(PendingConfirmation)
            .filter(PendingConfirmation.id == confirmation_id)
            .first()
        )
        result_payload: dict[str, Any] = {}

        if pending.entity_type == "task":
            result_payload = _apply_task_change(db, user_id, pending, now)
        elif pending.entity_type == "event":
            result_payload = _apply_event_change(db, user_id, pending, now)
        elif pending.entity_type == "alarm":
            result_payload = _apply_alarm_change(db, user_id, pending, now)
        elif pending.entity_type == "google_event":
            token = get_active_google_token(db, user_id)
            result_payload = apply_google_event_mutation_sync(
                access_token=token,
                action=pending.action,
                event_id=pending.entity_id,
                proposed_data=pending.proposed_data,
            )
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported entity type: {pending.entity_type}",
            )

        pending.status = "confirmed"
        pending.processed_at = now

        notif = Notification(
            user_id=user_id,
            title="Change Confirmed",
            message=pending.summary,
            type="confirmation",
            related_entity_type=pending.entity_type,
            related_entity_id=int(pending.entity_id)
            if pending.entity_id and pending.entity_id.isdigit()
            else (result_payload.get("id") if isinstance(result_payload.get("id"), int) else None),
            is_read=False,
            created_at=now,
        )
        db.add(notif)
        db.commit()
        db.refresh(pending)

        return {
            "confirmation": serialize_confirmation(pending),
            "applied": True,
            "message": "Confirmed and applied successfully.",
            "result": result_payload,
        }

    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to apply confirmed change: {str(exc)}",
        )


def cancel_pending_change(db: Session, user_id: int, confirmation_id: str) -> dict:
    pending = get_owned_confirmation(db, user_id, confirmation_id)
    now = utcnow()

    if pending.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Confirmation request cannot be cancelled (status: {pending.status}).",
        )

    pending.status = "cancelled"
    pending.processed_at = now
    db.commit()
    db.refresh(pending)

    return {
        "confirmation": serialize_confirmation(pending),
        "applied": False,
        "message": "Change cancelled. Original record remains untouched.",
        "result": pending.original_data,
    }


def _validate_original_state(record_updated_at: Optional[datetime], original_data: Optional[dict]) -> None:
    if not original_data:
        return
    expected_updated = original_data.get("updated_at")
    if expected_updated and record_updated_at:
        actual_updated = ensure_utc(record_updated_at).isoformat()
        if actual_updated != expected_updated:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Original record was modified after this confirmation was created. Please review and submit the update again.",
            )


def _apply_task_change(
    db: Session,
    user_id: int,
    pending: PendingConfirmation,
    now: datetime,
) -> dict[str, Any]:
    data = pending.proposed_data
    action = pending.action

    if action == "create":
        due_dt = parse_iso_datetime(data.get("due_date"))
        status_val = data.get("status", "To Do")
        task = Task(
            user_id=user_id,
            title=data["title"],
            description=data.get("description", ""),
            category=data.get("category", "General"),
            priority=data.get("priority", "Medium"),
            status=status_val,
            due_date=due_dt,
            completed_at=now if status_val == "Completed" else None,
            created_at=now,
            updated_at=now,
        )
        db.add(task)
        db.flush()
        pending.entity_id = str(task.id)
        return serialize_task(task)

    if not pending.entity_id or not pending.entity_id.isdigit():
        raise HTTPException(status_code=400, detail="Missing target task ID.")

    task = (
        db.query(Task)
        .filter(Task.id == int(pending.entity_id), Task.user_id == user_id)
        .first()
    )
    if task is None:
        raise HTTPException(status_code=404, detail="Target task no longer exists.")

    _validate_original_state(task.updated_at, pending.original_data)

    if action == "update":
        task.title = data["title"]
        task.description = data.get("description", "")
        task.category = data.get("category", "General")
        task.priority = data.get("priority", "Medium")
        new_status = data.get("status", "To Do")
        if new_status == "Completed" and task.status != "Completed":
            task.completed_at = now
        elif new_status != "Completed":
            task.completed_at = None
        task.status = new_status
        task.due_date = parse_iso_datetime(data.get("due_date"))
        task.updated_at = now
        db.flush()
        return serialize_task(task)

    if action == "complete":
        task.status = "Completed"
        task.completed_at = now
        task.updated_at = now
        db.flush()
        return serialize_task(task)

    if action == "status_change":
        new_status = data.get("status", "To Do")
        task.status = new_status
        task.completed_at = now if new_status == "Completed" else None
        task.updated_at = now
        db.flush()
        return serialize_task(task)

    if action == "delete":
        snapshot = serialize_task(task)
        db.delete(task)
        db.flush()
        return {"deleted": True, "deleted_task": snapshot}

    raise HTTPException(status_code=400, detail=f"Unsupported task action: {action}")


def _apply_event_change(
    db: Session,
    user_id: int,
    pending: PendingConfirmation,
    now: datetime,
) -> dict[str, Any]:
    data = pending.proposed_data
    action = pending.action

    if action == "create":
        ev = CalendarEvent(
            user_id=user_id,
            title=data["title"],
            description=data.get("description", ""),
            location=data.get("location", ""),
            category=data.get("category", "Meeting"),
            priority=data.get("priority", "Medium"),
            start_time=parse_iso_datetime(data["start_time"]),
            end_time=parse_iso_datetime(data["end_time"]),
            timezone=data.get("timezone", "UTC"),
            all_day=bool(data.get("all_day", False)),
            created_at=now,
            updated_at=now,
        )
        db.add(ev)
        db.flush()
        pending.entity_id = str(ev.id)
        return serialize_event(ev)

    if not pending.entity_id or not pending.entity_id.isdigit():
        raise HTTPException(status_code=400, detail="Missing target event ID.")

    ev = (
        db.query(CalendarEvent)
        .filter(CalendarEvent.id == int(pending.entity_id), CalendarEvent.user_id == user_id)
        .first()
    )
    if ev is None:
        raise HTTPException(status_code=404, detail="Target calendar event no longer exists.")

    _validate_original_state(ev.updated_at, pending.original_data)

    if action == "update":
        ev.title = data["title"]
        ev.description = data.get("description", "")
        ev.location = data.get("location", "")
        ev.category = data.get("category", "Meeting")
        ev.priority = data.get("priority", "Medium")
        ev.start_time = parse_iso_datetime(data["start_time"])
        ev.end_time = parse_iso_datetime(data["end_time"])
        ev.timezone = data.get("timezone", "UTC")
        ev.all_day = bool(data.get("all_day", False))
        ev.updated_at = now
        db.flush()
        return serialize_event(ev)

    if action == "reschedule":
        ev.start_time = parse_iso_datetime(data["start_time"])
        ev.end_time = parse_iso_datetime(data["end_time"])
        ev.timezone = data.get("timezone", ev.timezone)
        ev.updated_at = now
        db.flush()
        return serialize_event(ev)

    if action == "delete":
        snapshot = serialize_event(ev)
        db.delete(ev)
        db.flush()
        return {"deleted": True, "deleted_event": snapshot}

    raise HTTPException(status_code=400, detail=f"Unsupported event action: {action}")


def _apply_alarm_change(
    db: Session,
    user_id: int,
    pending: PendingConfirmation,
    now: datetime,
) -> dict[str, Any]:
    data = pending.proposed_data
    action = pending.action

    if action == "create":
        alarm = TaskAlarm(
            user_id=user_id,
            title=data["title"],
            notes=data.get("notes", ""),
            alarm_time=parse_iso_datetime(data["alarm_time"]),
            lead_minutes=int(data.get("lead_minutes", 0)),
            repeat_rule=data.get("repeat_rule", "once"),
            tone=data.get("tone", "warm_chime"),
            is_enabled=bool(data.get("is_enabled", True)),
            linked_entity_type=data.get("linked_entity_type", "custom"),
            linked_entity_id=data.get("linked_entity_id"),
            created_at=now,
            updated_at=now,
        )
        db.add(alarm)
        db.flush()
        pending.entity_id = str(alarm.id)
        return serialize_alarm(alarm)

    if not pending.entity_id or not pending.entity_id.isdigit():
        raise HTTPException(status_code=400, detail="Missing target alarm ID.")

    alarm = (
        db.query(TaskAlarm)
        .filter(TaskAlarm.id == int(pending.entity_id), TaskAlarm.user_id == user_id)
        .first()
    )
    if alarm is None:
        raise HTTPException(status_code=404, detail="Target alarm no longer exists.")

    _validate_original_state(alarm.updated_at, pending.original_data)

    if action == "update":
        alarm.title = data["title"]
        alarm.notes = data.get("notes", "")
        alarm.alarm_time = parse_iso_datetime(data["alarm_time"])
        alarm.lead_minutes = int(data.get("lead_minutes", 0))
        alarm.repeat_rule = data.get("repeat_rule", "once")
        alarm.tone = data.get("tone", "warm_chime")
        alarm.is_enabled = bool(data.get("is_enabled", True))
        alarm.updated_at = now
        db.flush()
        return serialize_alarm(alarm)

    if action == "delete":
        snapshot = serialize_alarm(alarm)
        db.delete(alarm)
        db.flush()
        return {"deleted": True, "deleted_alarm": snapshot}

    raise HTTPException(status_code=400, detail=f"Unsupported alarm action: {action}")

