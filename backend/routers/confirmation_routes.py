from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from auth import get_current_user
from database import get_db
from models import User
from schemas import ConfirmationDecisionResponse, PendingConfirmationResponse
from services.confirmation_service import (
    cancel_pending_change,
    confirm_pending_change,
    get_owned_confirmation,
    list_user_confirmations,
    serialize_confirmation,
)

router = APIRouter(prefix="/api/confirmations", tags=["User Confirmations"])


@router.get("", response_model=list[PendingConfirmationResponse])
def get_confirmations(
    status_filter: Optional[str] = Query(default="pending", alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return list_user_confirmations(db=db, user_id=current_user.id, status_filter=status_filter)


@router.get("/{confirmation_id}", response_model=PendingConfirmationResponse)
def get_confirmation(
    confirmation_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pending = get_owned_confirmation(db, current_user.id, confirmation_id)
    return serialize_confirmation(pending)


@router.post("/{confirmation_id}/confirm", response_model=ConfirmationDecisionResponse)
def confirm_change(
    confirmation_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return confirm_pending_change(db=db, user_id=current_user.id, confirmation_id=confirmation_id)


@router.post("/{confirmation_id}/cancel", response_model=ConfirmationDecisionResponse)
def cancel_change(
    confirmation_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return cancel_pending_change(db=db, user_id=current_user.id, confirmation_id=confirmation_id)
