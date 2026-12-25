import re

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.models.user import UserRole

PASSWORD_MIN_LENGTH = 11


def validate_password_strength(value: str) -> str:
    """Enforce minimum 11-character length and essential character classes."""
    errors: list[str] = []
    if len(value) < PASSWORD_MIN_LENGTH:
        errors.append(f"at least {PASSWORD_MIN_LENGTH} characters")
    if not re.search(r"[A-Z]", value):
        errors.append("an uppercase letter")
    if not re.search(r"[a-z]", value):
        errors.append("a lowercase letter")
    if not re.search(r"\d", value):
        errors.append("a number")
    if not re.search(r"[^A-Za-z0-9]", value):
        errors.append("a special character")

    if errors:
        raise ValueError(f"Password must include {', '.join(errors)}.")
    return value


class SignupRequest(BaseModel):
    """Public user registration payload. Role is never accepted from client."""

    model_config = ConfigDict(extra="ignore")

    name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=PASSWORD_MIN_LENGTH, max_length=128)

    @field_validator("password")
    @classmethod
    def check_password_strength(cls, value: str) -> str:
        return validate_password_strength(value)


class LoginRequest(BaseModel):
    """User login payload."""

    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class UserResponse(BaseModel):
    """Publicly safe user representation (never includes password_hash)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: EmailStr
    role: UserRole


class AuthResponse(BaseModel):
    """Authentication response containing JWT access token and user profile."""

    token: str
    user: UserResponse
