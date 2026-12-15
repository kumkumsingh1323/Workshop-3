# SmartTask — AI-Powered Task & Calendar Assistant

SmartTask is a full-stack task, calendar, and analytics application built with **FastAPI + SQLite + SQLAlchemy + JWT** on the backend and **React + TypeScript + Tailwind CSS + Axios + Recharts** on the frontend.

Every task mutation, calendar event change, reschedule, deletion, or external Google Calendar edit passes through a **Pending Confirmation** workflow before being committed to the database.

demo link:https://ai.studio/apps/4b137416-246e-492f-a712-6438be9821f4
---

## Run Instructions

### 1. Backend (FastAPI + SQLite)

```bash
cd backend
cp .env.example .env
pip install -r requirements.txt
uvicorn main:app --reload
```

- FastAPI server: `http://127.0.0.1:8000`
- Swagger UI: `http://127.0.0.1:8000/docs`

### 2. Frontend (React + Vite)

From the repository root:

```bash
npm install
npm run dev
```

- Application UI: `http://localhost:3000`
- `server.ts` proxies `/api/*`, `/docs`, `/redoc`, and `/openapi.json` to FastAPI (`127.0.0.1:8000`) and automatically boots `uvicorn` if port `8000` is not already running.

### 3. Running Backend Tests

```bash
pytest -v backend/tests/test_api.py
```

---

## Optional Google Calendar OAuth Setup

By default, Google Calendar sync is **inactive** until credentials are configured in `backend/.env`:

1. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI` in `backend/.env`.
2. Restart the FastAPI server and open **Settings** inside SmartTask to connect your Google account.
3. All Google Calendar event creations, updates, and deletions still require explicit user confirmation before executing.
