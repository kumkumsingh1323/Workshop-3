from datetime import date, datetime, time, timedelta, timezone
from typing import Optional
from zoneinfo import ZoneInfo


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def ensure_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def parse_iso_datetime(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return ensure_utc(parsed)


def validate_timezone_name(tz_name: str) -> str:
    cleaned = (tz_name or "UTC").strip()
    if not cleaned:
        return "UTC"
    try:
        ZoneInfo(cleaned)
        return cleaned
    except Exception:
        return "UTC"


def day_bounds_utc(target_date: date) -> tuple[datetime, datetime]:
    return (
        datetime.combine(target_date, time.min, tzinfo=timezone.utc),
        datetime.combine(target_date, time.max, tzinfo=timezone.utc),
    )


def week_bounds_utc(target_date: date) -> tuple[date, date, datetime, datetime]:
    week_start = target_date - timedelta(days=target_date.weekday())
    week_end = week_start + timedelta(days=6)
    start_dt = datetime.combine(week_start, time.min, tzinfo=timezone.utc)
    end_dt = datetime.combine(week_end, time.max, tzinfo=timezone.utc)
    return week_start, week_end, start_dt, end_dt
