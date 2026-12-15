from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from auth import (
    create_access_token,
    get_current_user,
    get_token_payload,
    hash_password,
    revoke_token,
    verify_password,
)
from database import get_db
from models import Notification, User
from schemas import (
    AuthTokenResponse,
    PasswordChangeRequest,
    UserLogin,
    UserProfileUpdate,
    UserRegister,
    UserResponse,
)
from services.seed_service import seed_sample_workspace_for_user
from utils.date_utils import utcnow

router = APIRouter(prefix="/api/auth", tags=["Authentication & Profile"])


@router.post("/register", response_model=AuthTokenResponse, status_code=status.HTTP_201_CREATED)
def register_user(payload: UserRegister, db: Session = Depends(get_db)):
    email_normalized = payload.email.strip().lower()
    existing = db.query(User).filter(User.email == email_normalized).first()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        )

    now = utcnow()
    user = User(
        full_name=payload.full_name,
        email=email_normalized,
        password_hash=hash_password(payload.password),
        timezone=payload.timezone or "UTC",
        created_at=now,
        updated_at=now,
    )
    db.add(user)
    db.flush()

    welcome_notif = Notification(
        user_id=user.id,
        title="Welcome to SmartTask",
        message="Your workspace is ready. Every task or calendar change passes through your confirmation before taking effect.",
        type="system",
        is_read=False,
        created_at=now,
    )
    db.add(welcome_notif)
    db.commit()
    db.refresh(user)

    if payload.seed_sample:
        seed_sample_workspace_for_user(db, user)
        db.refresh(user)

    token, expires_in, _ = create_access_token(user.id)
    return AuthTokenResponse(
        access_token=token,
        token_type="bearer",
        expires_in=expires_in,
        user=UserResponse.model_validate(user),
    )


@router.post("/login", response_model=AuthTokenResponse)
def login_user(payload: UserLogin, db: Session = Depends(get_db)):
    email_normalized = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email_normalized).first()
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token, expires_in, _ = create_access_token(user.id)
    return AuthTokenResponse(
        access_token=token,
        token_type="bearer",
        expires_in=expires_in,
        user=UserResponse.model_validate(user),
    )


@router.post("/logout")
def logout_user(
    payload: dict = Depends(get_token_payload),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    revoke_token(payload, current_user.id, db)
    return {"message": "Signed out successfully."}


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return UserResponse.model_validate(current_user)


@router.put("/me", response_model=UserResponse)
def update_me(
    payload: UserProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.full_name is not None:
        cleaned = payload.full_name.strip()
        if len(cleaned) < 2:
            raise HTTPException(status_code=422, detail="Full name must be at least 2 characters.")
        current_user.full_name = cleaned
    if payload.timezone is not None:
        current_user.timezone = payload.timezone
    current_user.updated_at = utcnow()
    db.commit()
    db.refresh(current_user)
    return UserResponse.model_validate(current_user)


@router.post("/change-password")
def change_password(
    payload: PasswordChangeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )
    current_user.password_hash = hash_password(payload.new_password)
    current_user.updated_at = utcnow()
    db.commit()
    return {"message": "Password updated successfully."}
