from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from models import TaskAlarm
from schemas import AlarmCreate, AlarmUpdate
from utils.date_utils import ensure_utc


def serialize_alarm(alarm: TaskAlarm) -> dict:
    return {
        "id": alarm.id,
        "user_id": alarm.user_id,
        "title": alarm.title,
        "notes": alarm.notes,
        "alarm_time": ensure_utc(alarm.alarm_time).isoformat(),
        "lead_minutes": alarm.lead_minutes,
        "repeat_rule": alarm.repeat_rule,
        "tone": alarm.tone,
        "is_enabled": alarm.is_enabled,
        "linked_entity_type": alarm.linked_entity_type,
        "linked_entity_id": alarm.linked_entity_id,
        "last_triggered_at": ensure_utc(alarm.last_triggered_at).isoformat()
        if alarm.last_triggered_at
        else None,
        "created_at": ensure_utc(alarm.created_at).isoformat(),
        "updated_at": ensure_utc(alarm.updated_at).isoformat(),
    }


def get_owned_alarm(db: Session, user_id: int, alarm_id: int) -> TaskAlarm:
    alarm = db.query(TaskAlarm).filter(TaskAlarm.id == alarm_id).first()
    if alarm is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alarm not found.")
    if alarm.user_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this alarm.",
        )
    return alarm


def list_alarms(db: Session, user_id: int) -> list[dict]:
    items = (
        db.query(TaskAlarm)
        .filter(TaskAlarm.user_id == user_id)
        .order_by(TaskAlarm.alarm_time.asc())
        .all()
    )
    return [serialize_alarm(item) for item in items]


def build_proposed_alarm_create(payload: AlarmCreate) -> dict:
    return {
        "title": payload.title,
        "notes": payload.notes,
        "alarm_time": ensure_utc(payload.alarm_time).isoformat(),
        "lead_minutes": payload.lead_minutes,
        "repeat_rule": payload.repeat_rule,
        "tone": payload.tone,
        "is_enabled": payload.is_enabled,
        "linked_entity_type": payload.linked_entity_type or "custom",
        "linked_entity_id": payload.linked_entity_id,
    }


def build_proposed_alarm_update(alarm: TaskAlarm, payload: AlarmUpdate) -> dict:
    return {
        "title": payload.title if payload.title is not None else alarm.title,
        "notes": payload.notes if payload.notes is not None else alarm.notes,
        "alarm_time": (
            ensure_utc(payload.alarm_time).isoformat()
            if payload.alarm_time is not None
            else ensure_utc(alarm.alarm_time).isoformat()
        ),
        "lead_minutes": (
            payload.lead_minutes if payload.lead_minutes is not None else alarm.lead_minutes
        ),
        "repeat_rule": (
            payload.repeat_rule if payload.repeat_rule is not None else alarm.repeat_rule
        ),
        "tone": payload.tone if payload.tone is not None else alarm.tone,
        "is_enabled": payload.is_enabled if payload.is_enabled is not None else alarm.is_enabled,
    }
