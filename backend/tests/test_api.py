from datetime import datetime, timedelta, timezone
from pathlib import Path
import sys

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from database import Base, get_db
from main import app
from models import PendingConfirmation, Task
from utils.date_utils import utcnow

TEST_DB_PATH = BACKEND_DIR / "test_smarttask.db"
TEST_DATABASE_URL = f"sqlite:///{TEST_DB_PATH}"

test_engine = create_engine(
    TEST_DATABASE_URL,
    connect_args={"check_same_thread": False},
    future=True,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine, future=True)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture(autouse=True)
def reset_database():
    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)
    yield
    Base.metadata.drop_all(bind=test_engine)


client = TestClient(app)


def register_and_login(
    email: str = "alex@smarttask.dev",
    password: str = "StrongPass123!",
    full_name: str = "Alex Rivera",
):
    res = client.post(
        "/api/auth/register",
        json={"full_name": full_name, "email": email, "password": password, "timezone": "UTC"},
    )
    assert res.status_code == 201, res.text
    data = res.json()
    return data["access_token"], data["user"]


def auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_auth_register_login_logout_and_protected_routes():
    unauth = client.get("/api/tasks")
    assert unauth.status_code == 401

    _, user = register_and_login()
    assert user["email"] == "alex@smarttask.dev"

    login_res = client.post(
        "/api/auth/login",
        json={"email": "alex@smarttask.dev", "password": "StrongPass123!"},
    )
    assert login_res.status_code == 200
    login_token = login_res.json()["access_token"]

    bad_login = client.post(
        "/api/auth/login",
        json={"email": "alex@smarttask.dev", "password": "WrongPassword"},
    )
    assert bad_login.status_code == 401

    me_res = client.get("/api/auth/me", headers=auth_headers(login_token))
    assert me_res.status_code == 200
    assert me_res.json()["full_name"] == "Alex Rivera"

    logout_res = client.post("/api/auth/logout", headers=auth_headers(login_token))
    assert logout_res.status_code == 200

    revoked_me = client.get("/api/auth/me", headers=auth_headers(login_token))
    assert revoked_me.status_code == 401


def test_task_confirmation_workflow_create_update_status_complete_delete_and_cancel():
    token, _ = register_and_login()
    headers = auth_headers(token)
    due_future = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()

    # Create task proposal
    create_req = client.post(
        "/api/tasks",
        headers=headers,
        json={
            "title": "Finalize Q4 Roadmap",
            "description": "Review engineering milestones",
            "category": "Product",
            "priority": "High",
            "due_date": due_future,
        },
    )
    assert create_req.status_code == 202
    pending = create_req.json()
    assert pending["status"] == "pending"
    assert pending["original_data"] is None
    assert pending["proposed_data"]["title"] == "Finalize Q4 Roadmap"
    assert pending["proposed_data"]["status"] == "To Do"

    # Not yet in DB before confirmation
    assert len(client.get("/api/tasks", headers=headers).json()) == 0

    # Confirm creation
    confirm_res = client.post(f"/api/confirmations/{pending['confirmation_id']}/confirm", headers=headers)
    assert confirm_res.status_code == 200
    assert confirm_res.json()["applied"] is True
    task_id = confirm_res.json()["result"]["id"]

    # Duplicate confirmation blocked (409)
    dup_res = client.post(f"/api/confirmations/{pending['confirmation_id']}/confirm", headers=headers)
    assert dup_res.status_code == 409

    # Update request -> Cancel -> original data unchanged
    upd_req = client.put(
        f"/api/tasks/{task_id}",
        headers=headers,
        json={"title": "Mutated Title Should Not Persist", "priority": "Low"},
    )
    assert upd_req.status_code == 202
    upd_conf = upd_req.json()
    assert upd_conf["original_data"]["title"] == "Finalize Q4 Roadmap"

    cancel_res = client.post(f"/api/confirmations/{upd_conf['confirmation_id']}/cancel", headers=headers)
    assert cancel_res.status_code == 200
    assert cancel_res.json()["applied"] is False

    task_after_cancel = client.get(f"/api/tasks/{task_id}", headers=headers).json()
    assert task_after_cancel["title"] == "Finalize Q4 Roadmap"
    assert task_after_cancel["priority"] == "High"

    # Change status via confirmation
    status_req = client.patch(
        f"/api/tasks/{task_id}/status",
        headers=headers,
        json={"status": "In Progress"},
    )
    assert status_req.status_code == 202
    status_conf_id = status_req.json()["confirmation_id"]
    status_done = client.post(f"/api/confirmations/{status_conf_id}/confirm", headers=headers)
    assert status_done.status_code == 200
    assert status_done.json()["result"]["status"] == "In Progress"

    # Filter by deadline & priority
    filtered = client.get("/api/tasks?priority=High&deadline=week", headers=headers)
    assert filtered.status_code == 200
    assert len(filtered.json()) == 1

    # Complete task via confirmation
    comp_req = client.patch(f"/api/tasks/{task_id}/complete", headers=headers)
    assert comp_req.status_code == 202
    comp_done = client.post(
        f"/api/confirmations/{comp_req.json()['confirmation_id']}/confirm",
        headers=headers,
    )
    assert comp_done.status_code == 200
    assert comp_done.json()["result"]["status"] == "Completed"

    # Delete task via confirmation
    del_req = client.delete(f"/api/tasks/{task_id}", headers=headers)
    assert del_req.status_code == 202
    del_done = client.post(
        f"/api/confirmations/{del_req.json()['confirmation_id']}/confirm",
        headers=headers,
    )
    assert del_done.status_code == 200
    assert client.get("/api/tasks", headers=headers).json() == []


def test_calendar_operations_reschedule_upcoming_and_views():
    token, _ = register_and_login()
    headers = auth_headers(token)

    start = datetime.now(timezone.utc) + timedelta(days=1)
    end = start + timedelta(hours=1)

    bad_ev = client.post(
        "/api/events",
        headers=headers,
        json={"title": "Bad", "start_time": end.isoformat(), "end_time": start.isoformat()},
    )
    assert bad_ev.status_code == 422

    ev_req = client.post(
        "/api/events",
        headers=headers,
        json={
            "title": "Design Architecture Sync",
            "location": "Room 4B",
            "category": "Engineering",
            "priority": "High",
            "start_time": start.isoformat(),
            "end_time": end.isoformat(),
            "timezone": "UTC",
        },
    )
    assert ev_req.status_code == 202
    ev_created = client.post(
        f"/api/confirmations/{ev_req.json()['confirmation_id']}/confirm",
        headers=headers,
    ).json()["result"]
    ev_id = ev_created["id"]
    assert ev_created["priority"] == "High"

    # Upcoming events endpoints
    upcoming_res = client.get("/api/events/upcoming", headers=headers)
    assert upcoming_res.status_code == 200
    assert len(upcoming_res.json()) == 1

    cal_upcoming = client.get("/api/calendar/upcoming", headers=headers)
    assert cal_upcoming.status_code == 200
    assert len(cal_upcoming.json()["events"]) == 1

    # Monthly, weekly, daily agenda queries
    month_res = client.get(f"/api/calendar/month?year={start.year}&month={start.month}", headers=headers)
    assert month_res.status_code == 200
    assert len(month_res.json()["events"]) == 1

    week_res = client.get(f"/api/calendar/week?date={start.date().isoformat()}", headers=headers)
    assert week_res.status_code == 200
    assert len(week_res.json()["events"]) == 1

    day_res = client.get(f"/api/calendar/day?date={start.date().isoformat()}", headers=headers)
    assert day_res.status_code == 200
    assert len(day_res.json()["events"]) == 1

    # Reschedule via confirmation
    new_start = start + timedelta(days=1)
    new_end = new_start + timedelta(minutes=90)
    resched_req = client.patch(
        f"/api/events/{ev_id}/reschedule",
        headers=headers,
        json={"start_time": new_start.isoformat(), "end_time": new_end.isoformat()},
    )
    assert resched_req.status_code == 202
    resched_done = client.post(
        f"/api/confirmations/{resched_req.json()['confirmation_id']}/confirm",
        headers=headers,
    )
    assert resched_done.status_code == 200
    assert resched_done.json()["result"]["start_time"].startswith(new_start.date().isoformat())


def test_unauthorized_access_stale_state_and_expired_confirmation():
    token_a, _ = register_and_login("usera@smarttask.dev")
    token_b, _ = register_and_login("userb@smarttask.dev", full_name="User B")

    req_a = client.post(
        "/api/tasks",
        headers=auth_headers(token_a),
        json={"title": "User A Secret Task", "priority": "Medium"},
    )
    conf_id_a = req_a.json()["confirmation_id"]

    # Cross-user confirmation rejected
    assert client.post(f"/api/confirmations/{conf_id_a}/confirm", headers=auth_headers(token_b)).status_code == 403

    task_id = client.post(
        f"/api/confirmations/{conf_id_a}/confirm",
        headers=auth_headers(token_a),
    ).json()["result"]["id"]

    # Cross-user task read/delete rejected
    assert client.get(f"/api/tasks/{task_id}", headers=auth_headers(token_b)).status_code == 403
    assert client.delete(f"/api/tasks/{task_id}", headers=auth_headers(token_b)).status_code == 403

    # Original record state conflict check: two pending updates, confirm first, second fails with 409
    upd1 = client.put(f"/api/tasks/{task_id}", headers=auth_headers(token_a), json={"title": "Update One"}).json()
    upd2 = client.put(f"/api/tasks/{task_id}", headers=auth_headers(token_a), json={"title": "Update Two"}).json()

    assert client.post(f"/api/confirmations/{upd1['confirmation_id']}/confirm", headers=auth_headers(token_a)).status_code == 200
    stale_res = client.post(f"/api/confirmations/{upd2['confirmation_id']}/confirm", headers=auth_headers(token_a))
    assert stale_res.status_code == 409

    # Expiry check
    req_exp = client.post(
        "/api/tasks",
        headers=auth_headers(token_a),
        json={"title": "Expiring Task", "priority": "Low"},
    )
    exp_conf_id = req_exp.json()["confirmation_id"]

    db = TestingSessionLocal()
    rec = db.query(PendingConfirmation).filter(PendingConfirmation.id == exp_conf_id).first()
    rec.expires_at = utcnow() - timedelta(minutes=1)
    db.commit()
    db.close()

    assert client.post(f"/api/confirmations/{exp_conf_id}/confirm", headers=auth_headers(token_a)).status_code == 410


def test_analytics_notifications_and_google_status():
    token, _ = register_and_login()
    headers = auth_headers(token)

    past_due = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    future_due = (datetime.now(timezone.utc) + timedelta(days=3)).isoformat()

    c1 = client.post(
        "/api/tasks",
        headers=headers,
        json={"title": "Overdue Audit", "priority": "High", "category": "Finance", "due_date": past_due},
    ).json()["confirmation_id"]
    client.post(f"/api/confirmations/{c1}/confirm", headers=headers)

    c2 = client.post(
        "/api/tasks",
        headers=headers,
        json={"title": "Upcoming Release", "priority": "Medium", "category": "Engineering", "due_date": future_due},
    ).json()["confirmation_id"]
    client.post(f"/api/confirmations/{c2}/confirm", headers=headers)

    analytics = client.get("/api/tasks/analytics", headers=headers)
    assert analytics.status_code == 200
    a_data = analytics.json()
    assert a_data["total_tasks"] == 2
    assert a_data["overdue_tasks"] == 1
    assert len(a_data["weekly_progress"]) == 7
    assert len(a_data["monthly_progress"]) == 4
    assert len(a_data["priority_distribution"]) == 3
    assert len(a_data["upcoming_deadlines"]) == 1

    notifs = client.get("/api/notifications", headers=headers)
    assert notifs.status_code == 200
    n_data = notifs.json()
    assert n_data["unread_count"] >= 1
    assert any(n["type"] == "overdue" for n in n_data["notifications"])

    g_status = client.get("/api/calendar/google/status", headers=headers)
    assert g_status.status_code == 200
    assert g_status.json()["sync_active"] is False


def test_alarms_confirmation_toggle_ack_and_ownership():
    token_a, _ = register_and_login("alarma@smarttask.dev")
    token_b, _ = register_and_login("alarmb@smarttask.dev", full_name="Alarm User B")
    headers_a = auth_headers(token_a)
    headers_b = auth_headers(token_b)

    alarm_dt = (datetime.now(timezone.utc) + timedelta(hours=3)).isoformat()
    req = client.post(
        "/api/alarms",
        headers=headers_a,
        json={
            "title": "Standup Alarm",
            "notes": "Join team sync",
            "alarm_time": alarm_dt,
            "lead_minutes": 15,
            "repeat_rule": "weekdays",
            "tone": "warm_chime",
        },
    )
    assert req.status_code == 202
    conf_id = req.json()["confirmation_id"]
    assert client.get("/api/alarms", headers=headers_a).json() == []

    conf_res = client.post(f"/api/confirmations/{conf_id}/confirm", headers=headers_a)
    assert conf_res.status_code == 200
    alarm = conf_res.json()["result"]
    alarm_id = alarm["id"]
    assert alarm["lead_minutes"] == 15
    assert alarm["repeat_rule"] == "weekdays"
    assert alarm["is_enabled"] is True

    assert client.patch(f"/api/alarms/{alarm_id}/toggle", headers=headers_b).status_code == 403

    toggled = client.patch(f"/api/alarms/{alarm_id}/toggle", headers=headers_a)
    assert toggled.status_code == 200
    assert toggled.json()["is_enabled"] is False

    acked = client.post(f"/api/alarms/{alarm_id}/ack", headers=headers_a)
    assert acked.status_code == 200
    assert acked.json()["last_triggered_at"] is not None

    del_req = client.delete(f"/api/alarms/{alarm_id}", headers=headers_a)
    assert del_req.status_code == 202
    del_conf = client.post(
        f"/api/confirmations/{del_req.json()['confirmation_id']}/confirm",
        headers=headers_a,
    )
    assert del_conf.status_code == 200
    assert client.get("/api/alarms", headers=headers_a).json() == []


def test_assistant_messages_and_optional_confirmation():
    token_a, _ = register_and_login("chata@smarttask.dev")
    token_b, _ = register_and_login("chatb@smarttask.dev", full_name="Chat User B")
    headers_a = auth_headers(token_a)
    headers_b = auth_headers(token_b)

    due_iso = (datetime.now(timezone.utc) + timedelta(hours=4)).isoformat()
    save_res = client.post(
        "/api/assistant/messages",
        headers=headers_a,
        json={
            "user_content": "Remind me to send the client reply in 4 hours",
            "assistant_content": "I have drafted a High priority task for your client reply. Click Confirm to add it.",
            "action_proposal": {
                "kind": "task",
                "title": "Send client reply",
                "description": "Drafted via AI Assistant",
                "category": "Communication",
                "priority": "High",
                "due_date": due_iso,
            },
        },
    )
    assert save_res.status_code == 201
    data = save_res.json()
    assert data["user_message"]["role"] == "user"
    assert data["assistant_message"]["role"] == "assistant"
    assert data["confirmation"] is not None
    conf_id = data["confirmation"]["confirmation_id"]

    # History visible only to owner
    hist_a = client.get("/api/assistant/messages", headers=headers_a).json()
    assert len(hist_a) == 2
    assert hist_a[1]["suggested_confirmation_id"] == conf_id
    assert client.get("/api/assistant/messages", headers=headers_b).json() == []

    # Confirming creates the task
    confirm_res = client.post(f"/api/confirmations/{conf_id}/confirm", headers=headers_a)
    assert confirm_res.status_code == 200
    assert confirm_res.json()["result"]["title"] == "Send client reply"

    # Clear conversation
    clr_res = client.delete("/api/assistant/messages", headers=headers_a)
    assert clr_res.status_code == 200
    assert clr_res.json()["cleared"] == 2
    assert client.get("/api/assistant/messages", headers=headers_a).json() == []


def test_workspace_seed_sample_data():
    token_plain, _ = register_and_login("plainseed@smarttask.dev")
    headers_plain = auth_headers(token_plain)
    assert client.get("/api/tasks", headers=headers_plain).json() == []

    seed_res = client.post("/api/workspace/seed-sample", headers=headers_plain)
    assert seed_res.status_code == 200
    assert seed_res.json()["tasks_added"] >= 5
    assert seed_res.json()["events_added"] >= 3
    assert seed_res.json()["alarms_added"] >= 3
    assert len(client.get("/api/tasks", headers=headers_plain).json()) >= 5
    assert len(client.get("/api/alarms", headers=headers_plain).json()) >= 3

    # Idempotent re-seed adds zero duplicates
    seed_again = client.post("/api/workspace/seed-sample", headers=headers_plain)
    assert seed_again.status_code == 200
    assert seed_again.json()["tasks_added"] == 0

    # Registration with seed_sample=True populates immediately
    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Seeded User",
            "email": "seededuser@smarttask.dev",
            "password": "Password123!",
            "timezone": "UTC",
            "seed_sample": True,
        },
    )
    assert reg.status_code == 201
    reg_headers = auth_headers(reg.json()["access_token"])
    assert len(client.get("/api/tasks", headers=reg_headers).json()) >= 5
    assert len(client.get("/api/events", headers=reg_headers).json()) >= 3


