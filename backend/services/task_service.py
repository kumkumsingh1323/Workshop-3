from collections import defaultdict
from datetime import datetime, timedelta
from typing import Optional
from fastapi import HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from models import Task
from schemas import TaskCreate, TaskStatus, TaskUpdate, normalize_priority, normalize_status
from utils.date_utils import ensure_utc, utcnow


PRIORITY_COLORS = {
    "High": "#DC2626",
    "Medium": "#EA580C",
    "Low": "#FB923C",
}


def serialize_task(task: Task) -> dict:
    now = utcnow()
    due = ensure_utc(task.due_date)
    is_overdue = bool(due and task.status != "Completed" and due < now)
    return {
        "id": task.id,
        "user_id": task.user_id,
        "title": task.title,
        "description": task.description,
        "category": task.category,
        "priority": task.priority,
        "status": task.status,
        "due_date": due.isoformat() if due else None,
        "completed_at": ensure_utc(task.completed_at).isoformat() if task.completed_at else None,
        "created_at": ensure_utc(task.created_at).isoformat() if task.created_at else None,
        "updated_at": ensure_utc(task.updated_at).isoformat() if task.updated_at else None,
        "is_overdue": is_overdue,
    }


def get_owned_task(db: Session, user_id: int, task_id: int) -> Task:
    task = db.query(Task).filter(Task.id == task_id).first()
    if task is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")
    if task.user_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this task.",
        )
    return task


def list_tasks(
    db: Session,
    user_id: int,
    search: Optional[str] = None,
    category: Optional[str] = None,
    priority: Optional[str] = None,
    status_filter: Optional[str] = None,
    deadline: Optional[str] = None,
    due_before: Optional[datetime] = None,
    due_after: Optional[datetime] = None,
    overdue_only: bool = False,
) -> list[dict]:
    query = db.query(Task).filter(Task.user_id == user_id)

    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Task.title.ilike(term),
                Task.description.ilike(term),
                Task.category.ilike(term),
            )
        )

    if category and category.strip() and category.lower() != "all":
        query = query.filter(Task.category.ilike(category.strip()))

    if priority and priority.strip() and priority.lower() != "all":
        try:
            norm_p = normalize_priority(priority)
            query = query.filter(Task.priority == norm_p)
        except ValueError:
            pass

    if status_filter and status_filter.strip() and status_filter.lower() != "all":
        try:
            norm_s = normalize_status(status_filter)
            query = query.filter(Task.status == norm_s)
        except ValueError:
            pass

    if due_before is not None:
        query = query.filter(Task.due_date.isnot(None), Task.due_date <= ensure_utc(due_before))
    if due_after is not None:
        query = query.filter(Task.due_date.isnot(None), Task.due_date >= ensure_utc(due_after))

    now = utcnow()
    if deadline and deadline.strip().lower() != "all":
        dl = deadline.strip().lower()
        if dl == "today":
            end_today = now.replace(hour=23, minute=59, second=59, microsecond=999999)
            start_today = now.replace(hour=0, minute=0, second=0, microsecond=0)
            query = query.filter(Task.due_date >= start_today, Task.due_date <= end_today)
        elif dl == "week":
            end_week = now + timedelta(days=7)
            query = query.filter(Task.due_date >= now, Task.due_date <= end_week)
        elif dl == "upcoming":
            query = query.filter(Task.due_date >= now, Task.status != "Completed")
        elif dl == "overdue":
            overdue_only = True

    tasks = query.order_by(Task.due_date.asc().nullslast(), Task.created_at.desc()).all()
    serialized = [serialize_task(t) for t in tasks]
    if overdue_only:
        serialized = [t for t in serialized if t["is_overdue"]]
    return serialized


def build_proposed_task_create(payload: TaskCreate) -> dict:
    return {
        "title": payload.title,
        "description": payload.description,
        "category": payload.category,
        "priority": payload.priority,
        "status": payload.status,
        "due_date": payload.due_date.isoformat() if payload.due_date else None,
    }


def build_proposed_task_update(existing: Task, payload: TaskUpdate) -> dict:
    orig = serialize_task(existing)
    updates = payload.model_dump(exclude_unset=True)
    return {
        "title": updates.get("title", orig["title"]),
        "description": updates.get("description", orig["description"]),
        "category": updates.get("category", orig["category"]),
        "priority": updates.get("priority", orig["priority"]),
        "status": updates.get("status", orig["status"]),
        "due_date": (
            updates["due_date"].isoformat()
            if "due_date" in updates and updates["due_date"] is not None
            else (None if "due_date" in updates else orig["due_date"])
        ),
    }


def build_proposed_task_complete(existing: Task) -> dict:
    orig = serialize_task(existing)
    return {
        **orig,
        "status": "Completed",
        "completed_at": utcnow().isoformat(),
    }


def build_proposed_task_status(existing: Task, new_status: TaskStatus) -> dict:
    orig = serialize_task(existing)
    return {
        **orig,
        "status": new_status,
        "completed_at": utcnow().isoformat() if new_status == "Completed" else None,
    }


def get_task_analytics(db: Session, user_id: int) -> dict:
    now = utcnow()
    tasks = db.query(Task).filter(Task.user_id == user_id).all()

    total_tasks = len(tasks)
    completed_tasks = sum(1 for t in tasks if t.status == "Completed")
    in_progress_tasks = sum(1 for t in tasks if t.status == "In Progress")
    pending_tasks = sum(1 for t in tasks if t.status != "Completed")
    overdue_tasks = sum(
        1
        for t in tasks
        if t.status != "Completed" and t.due_date is not None and ensure_utc(t.due_date) < now
    )

    productivity_percentage = round((completed_tasks / total_tasks) * 100, 1) if total_tasks > 0 else 0.0

    # Weekly progress (last 7 days)
    today_date = now.date()
    weekly_progress = []
    for offset in range(6, -1, -1):
        day = today_date - timedelta(days=offset)
        created_count = sum(1 for t in tasks if ensure_utc(t.created_at).date() == day)
        completed_count = sum(
            1
            for t in tasks
            if t.status == "Completed"
            and ensure_utc(t.completed_at or t.updated_at).date() == day
        )
        due_count = sum(1 for t in tasks if t.due_date and ensure_utc(t.due_date).date() == day)
        weekly_progress.append(
            {
                "day": day.strftime("%a"),
                "date": day.isoformat(),
                "created": created_count,
                "completed": completed_count,
                "due": due_count,
            }
        )

    # Monthly progress (4 rolling 7-day blocks)
    monthly_progress = []
    for w_idx in range(4):
        start_offset = 27 - (w_idx * 7)
        end_offset = max(0, start_offset - 6)
        block_start = today_date - timedelta(days=start_offset)
        block_end = today_date - timedelta(days=end_offset)
        created_count = sum(
            1 for t in tasks if block_start <= ensure_utc(t.created_at).date() <= block_end
        )
        completed_count = sum(
            1
            for t in tasks
            if t.status == "Completed"
            and block_start <= ensure_utc(t.completed_at or t.updated_at).date() <= block_end
        )
        monthly_progress.append(
            {
                "week": f"Week {w_idx + 1}",
                "range": f"{block_start.strftime('%b %d')}–{block_end.strftime('%b %d')}",
                "created": created_count,
                "completed": completed_count,
            }
        )

    # Priority distribution (High, Medium, Low)
    priority_counts = defaultdict(int)
    for t in tasks:
        priority_counts[t.priority] += 1

    priority_distribution = [
        {
            "key": p.lower(),
            "name": p,
            "count": priority_counts[p],
            "fill": PRIORITY_COLORS[p],
        }
        for p in ["High", "Medium", "Low"]
    ]

    # Category distribution
    cat_map: dict[str, dict[str, int]] = defaultdict(lambda: {"total": 0, "completed": 0})
    for t in tasks:
        cat_map[t.category]["total"] += 1
        if t.status == "Completed":
            cat_map[t.category]["completed"] += 1

    category_distribution = [
        {
            "category": cat,
            "total": counts["total"],
            "completed": counts["completed"],
            "pending": counts["total"] - counts["completed"],
        }
        for cat, counts in sorted(cat_map.items(), key=lambda x: x[1]["total"], reverse=True)
    ]

    # Upcoming deadlines
    upcoming_tasks = [
        t
        for t in tasks
        if t.status != "Completed" and t.due_date is not None and ensure_utc(t.due_date) >= now
    ]
    upcoming_tasks.sort(key=lambda t: ensure_utc(t.due_date))
    upcoming_deadlines = [serialize_task(t) for t in upcoming_tasks[:6]]

    return {
        "total_tasks": total_tasks,
        "completed_tasks": completed_tasks,
        "pending_tasks": pending_tasks,
        "in_progress_tasks": in_progress_tasks,
        "overdue_tasks": overdue_tasks,
        "productivity_percentage": productivity_percentage,
        "weekly_progress": weekly_progress,
        "monthly_progress": monthly_progress,
        "priority_distribution": priority_distribution,
        "category_distribution": category_distribution,
        "upcoming_deadlines": upcoming_deadlines,
    }
