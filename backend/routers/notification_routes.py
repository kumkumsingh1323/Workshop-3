from datetime import timedelta
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from auth import get_current_user
from database import get_db
from models import CalendarEvent, Notification, Task, User
from schemas import NotificationListResponse, NotificationResponse
from utils.date_utils import ensure_utc, utcnow

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])


def sync_dynamic_notifications(db: Session, user_id: int) -> None:
    now = utcnow()
    soon_deadline = now + timedelta(hours=24)
    soon_event = now + timedelta(hours=4)

    existing_keys = {
        row[0]
        for row in db.query(Notification.dedupe_key)
        .filter(Notification.user_id == user_id, Notification.dedupe_key.isnot(None))
        .all()
    }

    tasks = db.query(Task).filter(Task.user_id == user_id, Task.status != "Completed").all()
    new_items: list[Notification] = []

    for task in tasks:
        if not task.due_date:
            continue
        due = ensure_utc(task.due_date)
        if due < now:
            key = f"overdue:task:{task.id}:{due.date().isoformat()}"
            if key not in existing_keys:
                new_items.append(
                    Notification(
                        user_id=user_id,
                        title="Overdue Task",
                        message=f"\"{task.title}\" was due on {due.strftime('%b %d, %Y at %H:%M UTC')}.",
                        type="overdue",
                        related_entity_type="task",
                        related_entity_id=task.id,
                        dedupe_key=key,
                        is_read=False,
                        created_at=now,
                    )
                )
                existing_keys.add(key)
        elif now <= due <= soon_deadline:
            key = f"upcoming:task:{task.id}:{due.date().isoformat()}"
            if key not in existing_keys:
                new_items.append(
                    Notification(
                        user_id=user_id,
                        title="Upcoming Deadline",
                        message=f"\"{task.title}\" is due on {due.strftime('%b %d, %Y at %H:%M UTC')}.",
                        type="upcoming_deadline",
                        related_entity_type="task",
                        related_entity_id=task.id,
                        dedupe_key=key,
                        is_read=False,
                        created_at=now,
                    )
                )
                existing_keys.add(key)

    events = (
        db.query(CalendarEvent)
        .filter(
            CalendarEvent.user_id == user_id,
            CalendarEvent.start_time >= now,
            CalendarEvent.start_time <= soon_event,
        )
        .all()
    )
    for ev in events:
        start = ensure_utc(ev.start_time)
        key = f"reminder:event:{ev.id}:{start.isoformat()}"
        if key not in existing_keys:
            new_items.append(
                Notification(
                    user_id=user_id,
                    title="Event Reminder",
                    message=f"\"{ev.title}\" starts at {start.strftime('%H:%M UTC')}.",
                    type="event_reminder",
                    related_entity_type="event",
                    related_entity_id=ev.id,
                    dedupe_key=key,
                    is_read=False,
                    created_at=now,
                )
            )
            existing_keys.add(key)

    if new_items:
        db.add_all(new_items)
        db.commit()


@router.get("", response_model=NotificationListResponse)
def get_notifications(
    unread_only: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sync_dynamic_notifications(db, current_user.id)

    query = db.query(Notification).filter(Notification.user_id == current_user.id)
    if unread_only:
        query = query.filter(Notification.is_read.is_(False))

    items = query.order_by(Notification.created_at.desc()).limit(100).all()
    unread_count = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id, Notification.is_read.is_(False))
        .count()
    )
    return NotificationListResponse(
        notifications=[NotificationResponse.model_validate(i) for i in items],
        unread_count=unread_count,
    )


@router.patch("/{notification_id}/read", response_model=NotificationResponse)
def mark_notification_read(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notif = db.query(Notification).filter(Notification.id == notification_id).first()
    if notif is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")
    if notif.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    notif.is_read = True
    db.commit()
    db.refresh(notif)
    return NotificationResponse.model_validate(notif)


@router.patch("/read-all")
def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(Notification).filter(
        Notification.user_id == current_user.id,
        Notification.is_read.is_(False),
    ).update({"is_read": True}, synchronize_session=False)
    db.commit()
    return {"message": "All notifications marked as read."}


@router.delete("/{notification_id}")
def delete_notification(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notif = db.query(Notification).filter(Notification.id == notification_id).first()
    if notif is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")
    if notif.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    db.delete(notif)
    db.commit()
    return {"deleted": True}
