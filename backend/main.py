from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
import sys

# Ensure backend directory is on sys.path whether run from backend/ or repo root
BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import httpx
from sqlalchemy.orm import Session

from auth import get_current_user, hash_password
from database import Base, SessionLocal, engine, get_db
from models import CalendarEvent, Notification, Task, TaskAlarm, User
from routers import (
    alarm_routes,
    assistant_routes,
    auth_routes,
    calendar_routes,
    confirmation_routes,
    event_routes,
    notification_routes,
    task_routes,
)
from schemas import AIPromptRequest, EventCreate, PendingConfirmationResponse, TaskCreate
from services.calendar_service import build_proposed_event_create
from services.confirmation_service import create_pending_confirmation, serialize_confirmation
from services.seed_service import seed_sample_workspace_for_user
from services.task_service import build_proposed_task_create
from utils.date_utils import utcnow

load_dotenv(BACKEND_DIR / ".env")


def seed_sample_data() -> None:
    if os.getenv("SMARTTASK_SEED_SAMPLE", "true").lower() != "true":
        return

    db = SessionLocal()
    try:
        now = utcnow()
        if db.query(User).count() == 0:
            demo_user = User(
                full_name="Alex Rivera",
                email="alex@smarttask.dev",
                password_hash=hash_password("SmartTask123!"),
                timezone="UTC",
                created_at=now - timedelta(days=14),
                updated_at=now - timedelta(days=14),
            )
            db.add(demo_user)
            db.commit()
            db.refresh(demo_user)

        # Ensure any existing empty workspace in live DB gets starter sample data
        for usr in db.query(User).all():
            task_count = db.query(Task).filter(Task.user_id == usr.id).count()
            event_count = db.query(CalendarEvent).filter(CalendarEvent.user_id == usr.id).count()
            alarm_count = db.query(TaskAlarm).filter(TaskAlarm.user_id == usr.id).count()
            if task_count == 0 and event_count == 0:
                seed_sample_workspace_for_user(db, usr)
            elif usr.email == "alex@smarttask.dev" and alarm_count == 0:
                seed_sample_workspace_for_user(db, usr)
    finally:
        db.close()


def init_db() -> None:
    Base.metadata.create_all(bind=engine)
    seed_sample_data()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="SmartTask API",
    description=(
        "AI-Powered Task & Calendar Assistant backend with JWT authentication, "
        "SQLite persistence, Recharts analytics, and mandatory two-step user confirmation workflow."
    ),
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    lifespan=lifespan,
)

raw_origins = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:3000,http://127.0.0.1:3000",
)
allowed_origins = [o.strip() for o in raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, exc: Exception):
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": f"Internal server error: {str(exc)}"},
    )


app.include_router(auth_routes.router)
app.include_router(task_routes.router)
app.include_router(event_routes.router)
app.include_router(calendar_routes.router)
app.include_router(alarm_routes.router)
app.include_router(assistant_routes.router)
app.include_router(notification_routes.router)
app.include_router(confirmation_routes.router)


@app.get("/api/health", tags=["Health"])
def health_check():
    return {
        "status": "ok",
        "service": "smarttask-fastapi",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/api/workspace/seed-sample", tags=["Workspace"])
def seed_sample_for_current_user(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    counts = seed_sample_workspace_for_user(db, current_user)
    return {
        "message": "Sample tasks, calendar events, and alarms loaded.",
        **counts,
    }


@app.post(
    "/api/ai/draft",
    response_model=PendingConfirmationResponse,
    status_code=status.HTTP_202_ACCEPTED,
    tags=["AI Assistant"],
)
async def ai_draft_action(
    payload: AIPromptRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key or api_key == "MY_GEMINI_API_KEY":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gemini AI is not configured on the server. Set GEMINI_API_KEY in Secrets or use the manual New Task / Schedule Event forms.",
        )

    now_iso = datetime.now(timezone.utc).isoformat()
    system_instruction = (
        "You convert a user's productivity request into either a task or a calendar_event JSON object. "
        f"Current UTC time is {now_iso}. User timezone is {payload.timezone}. "
        "Return strict JSON with field 'kind' ('task' or 'event'). "
        "If 'task', include: title, description, category, priority ('High'|'Medium'|'Low'), status ('To Do'), due_date (ISO-8601 UTC string or null). "
        "If 'event', include: title, description, location, category, priority ('High'|'Medium'|'Low'), start_time (ISO-8601 UTC string), end_time (ISO-8601 UTC string strictly after start_time), timezone, all_day (boolean)."
    )

    url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent"
    request_body = {
        "system_instruction": {"parts": [{"text": system_instruction}]},
        "contents": [{"role": "user", "parts": [{"text": payload.prompt}]}],
        "generationConfig": {"responseMimeType": "application/json"},
    }

    async with httpx.AsyncClient(timeout=20.0) as client:
        res = await client.post(
            url,
            headers={
                "Content-Type": "application/json",
                "x-goog-api-key": api_key,
                "User-Agent": "aistudio-build",
            },
            json=request_body,
        )

    if res.status_code != 200:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"AI drafting service returned HTTP {res.status_code}. Please check your Gemini API key in Settings > Secrets.",
        )

    try:
        res_json = res.json()
        raw_text = res_json["candidates"][0]["content"]["parts"][0]["text"]
        parsed = json.loads(raw_text)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI response could not be parsed into a structured draft.",
        )

    kind = parsed.get("kind", "task")
    raw_priority = parsed.get("priority", "Medium")
    priority_val = raw_priority if raw_priority in {"High", "Medium", "Low"} else "Medium"

    if kind == "event":
        event_payload = EventCreate(
            title=parsed.get("title", "Scheduled Event"),
            description=parsed.get("description", ""),
            location=parsed.get("location", ""),
            category=parsed.get("category", "Meeting"),
            priority=priority_val,
            start_time=parsed["start_time"],
            end_time=parsed["end_time"],
            timezone=parsed.get("timezone", payload.timezone or "UTC"),
            all_day=bool(parsed.get("all_day", False)),
        )
        proposed = build_proposed_event_create(event_payload)
        pending = create_pending_confirmation(
            db=db,
            user_id=current_user.id,
            entity_type="event",
            action="create",
            entity_id=None,
            original_data=None,
            proposed_data=proposed,
            summary=f"AI Draft: Schedule event \"{proposed['title']}\"",
        )
        return serialize_confirmation(pending)

    task_payload = TaskCreate(
        title=parsed.get("title", "New Task"),
        description=parsed.get("description", ""),
        category=parsed.get("category", "General"),
        priority=priority_val,
        status="To Do",
        due_date=parsed.get("due_date"),
    )
    proposed = build_proposed_task_create(task_payload)
    pending = create_pending_confirmation(
        db=db,
        user_id=current_user.id,
        entity_type="task",
        action="create",
        entity_id=None,
        original_data=None,
        proposed_data=proposed,
        summary=f"AI Draft: Create task \"{proposed['title']}\" ({proposed['priority']} priority)",
    )
    return serialize_confirmation(pending)
