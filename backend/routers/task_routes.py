from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from auth import get_current_user
from database import get_db
from models import User
from schemas import (
    PendingConfirmationResponse,
    TaskCreate,
    TaskResponse,
    TaskStatusUpdate,
    TaskUpdate,
)
from services.confirmation_service import create_pending_confirmation, serialize_confirmation
from services.task_service import (
    build_proposed_task_complete,
    build_proposed_task_create,
    build_proposed_task_status,
    build_proposed_task_update,
    get_owned_task,
    get_task_analytics,
    list_tasks,
    serialize_task,
)

router = APIRouter(prefix="/api/tasks", tags=["Tasks"])


@router.get("", response_model=list[TaskResponse])
def get_tasks(
    search: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    priority: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    deadline: Optional[str] = Query(default=None, description="today | week | upcoming | overdue"),
    due_before: Optional[datetime] = Query(default=None),
    due_after: Optional[datetime] = Query(default=None),
    overdue_only: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return list_tasks(
        db=db,
        user_id=current_user.id,
        search=search,
        category=category,
        priority=priority,
        status_filter=status_filter,
        deadline=deadline,
        due_before=due_before,
        due_after=due_after,
        overdue_only=overdue_only,
    )


@router.get("/overdue", response_model=list[TaskResponse])
def get_overdue_tasks(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return list_tasks(db=db, user_id=current_user.id, overdue_only=True)


@router.get("/analytics")
def get_analytics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_task_analytics(db=db, user_id=current_user.id)


@router.get("/{task_id}", response_model=TaskResponse)
def get_task(
    task_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = get_owned_task(db, current_user.id, task_id)
    return serialize_task(task)


@router.post("", response_model=PendingConfirmationResponse, status_code=status.HTTP_202_ACCEPTED)
def request_create_task(
    payload: TaskCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    proposed = build_proposed_task_create(payload)
    pending = create_pending_confirmation(
        db=db,
        user_id=current_user.id,
        entity_type="task",
        action="create",
        entity_id=None,
        original_data=None,
        proposed_data=proposed,
        summary=f"Create task \"{proposed['title']}\" ({proposed['priority']} priority)",
    )
    return serialize_confirmation(pending)


@router.put("/{task_id}", response_model=PendingConfirmationResponse, status_code=status.HTTP_202_ACCEPTED)
def request_update_task(
    task_id: int,
    payload: TaskUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = get_owned_task(db, current_user.id, task_id)
    orig = serialize_task(task)
    proposed = build_proposed_task_update(task, payload)
    pending = create_pending_confirmation(
        db=db,
        user_id=current_user.id,
        entity_type="task",
        action="update",
        entity_id=str(task.id),
        original_data=orig,
        proposed_data=proposed,
        summary=f"Update task \"{orig['title']}\"",
    )
    return serialize_confirmation(pending)


@router.patch("/{task_id}/complete", response_model=PendingConfirmationResponse, status_code=status.HTTP_202_ACCEPTED)
def request_complete_task(
    task_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = get_owned_task(db, current_user.id, task_id)
    orig = serialize_task(task)
    proposed = build_proposed_task_complete(task)
    pending = create_pending_confirmation(
        db=db,
        user_id=current_user.id,
        entity_type="task",
        action="complete",
        entity_id=str(task.id),
        original_data=orig,
        proposed_data=proposed,
        summary=f"Mark task \"{orig['title']}\" as Completed",
    )
    return serialize_confirmation(pending)


@router.patch("/{task_id}/status", response_model=PendingConfirmationResponse, status_code=status.HTTP_202_ACCEPTED)
def request_change_task_status(
    task_id: int,
    payload: TaskStatusUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = get_owned_task(db, current_user.id, task_id)
    orig = serialize_task(task)
    proposed = build_proposed_task_status(task, payload.status)
    pending = create_pending_confirmation(
        db=db,
        user_id=current_user.id,
        entity_type="task",
        action="status_change",
        entity_id=str(task.id),
        original_data=orig,
        proposed_data=proposed,
        summary=f"Change status of \"{orig['title']}\" to {payload.status}",
    )
    return serialize_confirmation(pending)


@router.delete("/{task_id}", response_model=PendingConfirmationResponse, status_code=status.HTTP_202_ACCEPTED)
def request_delete_task(
    task_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = get_owned_task(db, current_user.id, task_id)
    orig = serialize_task(task)
    pending = create_pending_confirmation(
        db=db,
        user_id=current_user.id,
        entity_type="task",
        action="delete",
        entity_id=str(task.id),
        original_data=orig,
        proposed_data={"deleted": True, "id": task.id, "title": task.title},
        summary=f"Delete task \"{orig['title']}\"",
    )
    return serialize_confirmation(pending)
