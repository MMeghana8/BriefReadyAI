from typing import Optional
from pydantic import BaseModel, Field, field_validator


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=1, max_length=200)
    password: str = Field(..., min_length=1, max_length=200)

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if not cleaned or "@" not in cleaned:
            raise ValueError("Please enter a valid email address.")
        return cleaned

    @field_validator("password")
    @classmethod
    def validate_password(cls, v: str) -> str:
        if not v or not v.strip():
            raise ValueError("Password cannot be empty.")
        return v


class AuthUser(BaseModel):
    email: str
    display_name: str
    role: str


class LoginResponse(BaseModel):
    authenticated: bool = True
    user: AuthUser
    expires_at: str
    message: str
    access_token: Optional[str] = None


class SessionStatusResponse(BaseModel):
    authenticated: bool
    user: Optional[AuthUser] = None
    expires_at: Optional[str] = None


class LogoutResponse(BaseModel):
    authenticated: bool = False
    message: str
