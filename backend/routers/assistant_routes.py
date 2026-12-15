from datetime import timedelta
from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from auth import get_current_user
from database import get_db
from models import ChatMessage, PendingConfirmation, User
from schemas import (
    AlarmCreate,
    AssistantExchangeResponse,
    AssistantExchangeSave,
    ChatMessageResponse,
    EventCreate,
    TaskCreate,
)
from services.alarm_service import build_proposed_alarm_create
from services.calendar_service import build_proposed_event_create
from services.confirmation_service import create_pending_confirmation, serialize_confirmation
from services.task_service import build_proposed_task_create
from utils.date_utils import ensure_utc, utcnow

router = APIRouter(prefix="/api/assistant", tags=["AI Assistant"])


def _serialize_chat_message(
    msg: ChatMessage, conf_map: dict[str, PendingConfirmation]
) -> ChatMessageResponse:
    conf_data = None
    if msg.suggested_confirmation_id and msg.suggested_confirmation_id in conf_map:
        conf_data = serialize_confirmation(conf_map[msg.suggested_confirmation_id])
    return ChatMessageResponse(
        id=msg.id,
        user_id=msg.user_id,
        role=msg.role,
        content=msg.content,
        suggested_confirmation_id=msg.suggested_confirmation_id,
        confirmation=conf_data,
        created_at=ensure_utc(msg.created_at) or utcnow(),
    )


@router.get("/messages", response_model=list[ChatMessageResponse])
def list_assistant_messages(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(ChatMessage)
        .filter(ChatMessage.user_id == current_user.id)
        .order_by(ChatMessage.created_at.asc(), ChatMessage.id.asc())
        .all()
    )
    conf_ids = [r.suggested_confirmation_id for r in rows if r.suggested_confirmation_id]
    conf_map: dict[str, PendingConfirmation] = {}
    if conf_ids:
        confs = (
            db.query(PendingConfirmation)
            .filter(
                PendingConfirmation.user_id == current_user.id,
                PendingConfirmation.id.in_(conf_ids),
            )
            .all()
        )
        conf_map = {c.id: c for c in confs}

    return [_serialize_chat_message(row, conf_map) for row in rows]


@router.post(
    "/messages",
    response_model=AssistantExchangeResponse,
    status_code=status.HTTP_201_CREATED,
)
def save_assistant_exchange(
    payload: AssistantExchangeSave,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now = utcnow()
    user_msg = ChatMessage(
        user_id=current_user.id,
        role="user",
        content=payload.user_content.strip(),
        created_at=now,
    )
    db.add(user_msg)
    db.flush()

    created_confirmation: PendingConfirmation | None = None
    if payload.action_proposal is not None:
        prop = payload.action_proposal
        if prop.kind == "task":
            task_payload = TaskCreate(
                title=prop.title,
                description=prop.description,
                category=prop.category or "General",
                priority=prop.priority,
                status="To Do",
                due_date=prop.due_date,
            )
            proposed = build_proposed_task_create(task_payload)
            created_confirmation = create_pending_confirmation(
                db=db,
                user_id=current_user.id,
                entity_type="task",
                action="create",
                entity_id=None,
                original_data=None,
                proposed_data=proposed,
                summary=f'AI Assistant Draft: Create task "{proposed["title"]}" ({proposed["priority"]} priority)',
            )
        elif prop.kind == "event":
            start_dt = prop.start_time or (now + timedelta(hours=1))
            end_dt = prop.end_time
            if end_dt is None or end_dt <= start_dt:
                end_dt = start_dt + timedelta(hours=1)
            event_payload = EventCreate(
                title=prop.title,
                description=prop.description,
                location=prop.location or "",
                category=prop.category or "Meeting",
                priority=prop.priority,
                start_time=start_dt,
                end_time=end_dt,
                timezone=prop.timezone or current_user.timezone or "UTC",
                all_day=prop.all_day,
            )
            proposed = build_proposed_event_create(event_payload)
            created_confirmation = create_pending_confirmation(
                db=db,
                user_id=current_user.id,
                entity_type="event",
                action="create",
                entity_id=None,
                original_data=None,
                proposed_data=proposed,
                summary=f'AI Assistant Draft: Schedule event "{proposed["title"]}"',
            )
        elif prop.kind == "alarm":
            alarm_dt = prop.alarm_time or prop.due_date or prop.start_time or (now + timedelta(minutes=30))
            alarm_payload = AlarmCreate(
                title=prop.title,
                notes=prop.description,
                alarm_time=alarm_dt,
                lead_minutes=prop.lead_minutes,
                repeat_rule=prop.repeat_rule,
                tone=prop.tone,
                is_enabled=True,
                linked_entity_type="custom",
            )
            proposed = build_proposed_alarm_create(alarm_payload)
            created_confirmation = create_pending_confirmation(
                db=db,
                user_id=current_user.id,
                entity_type="alarm",
                action="create",
                entity_id=None,
                original_data=None,
                proposed_data=proposed,
                summary=f'AI Assistant Draft: Set alarm "{proposed["title"]}"',
            )

    assistant_msg = ChatMessage(
        user_id=current_user.id,
        role="assistant",
        content=payload.assistant_content.strip(),
        suggested_confirmation_id=created_confirmation.id if created_confirmation else None,
        created_at=now + timedelta(milliseconds=1),
    )
    db.add(assistant_msg)
    db.commit()
    db.refresh(user_msg)
    db.refresh(assistant_msg)

    conf_map = {created_confirmation.id: created_confirmation} if created_confirmation else {}
    serialized_conf = (
        serialize_confirmation(created_confirmation) if created_confirmation else None
    )

    return AssistantExchangeResponse(
        user_message=_serialize_chat_message(user_msg, conf_map),
        assistant_message=_serialize_chat_message(assistant_msg, conf_map),
        confirmation=serialized_conf,
    )


@router.delete("/messages")
def clear_assistant_messages(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    deleted = (
        db.query(ChatMessage)
        .filter(ChatMessage.user_id == current_user.id)
        .delete(synchronize_session=False)
    )
    db.commit()
    return {"cleared": deleted}
