from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import create_access_token, hash_password, verify_password
from app.models.user import User, UserRole
from app.schemas.auth import AuthResponse, LoginRequest, SignupRequest, UserResponse


def _normalize_email(email: str) -> str:
    return email.strip().lower()


def signup_user(db: Session, payload: SignupRequest) -> AuthResponse:
    """Register a new Fan user, hash password with Argon2, and issue a JWT."""
    normalized_email = _normalize_email(payload.email)
    existing = db.scalar(select(User).where(User.email == normalized_email))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user = User(
        name=payload.name.strip(),
        email=normalized_email,
        password_hash=hash_password(payload.password),
        # Enforce Fan role on public signup; never allow self-assigned Admin.
        role=UserRole.FAN,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )
    db.refresh(user)

    token = create_access_token(user_id=user.id, role=user.role.value)
    return AuthResponse(token=token, user=UserResponse.model_validate(user))


def login_user(db: Session, payload: LoginRequest) -> AuthResponse:
    """Authenticate an existing user by email and password and issue a JWT."""
    normalized_email = _normalize_email(payload.email)
    user = db.scalar(select(User).where(User.email == normalized_email))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = create_access_token(user_id=user.id, role=user.role.value)
    return AuthResponse(token=token, user=UserResponse.model_validate(user))
