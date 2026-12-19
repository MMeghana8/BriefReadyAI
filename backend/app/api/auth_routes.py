from fastapi import APIRouter, Depends, HTTPException, Request, Response, status

from app.core.config import Settings, get_settings
from app.core.rate_limit import enforce_rate_limit
from app.schemas.auth import (
    AuthUser,
    LoginRequest,
    LoginResponse,
    LogoutResponse,
    SessionStatusResponse,
)
from app.services.auth import AuthStore, get_auth_store

SESSION_COOKIE_NAME = "briefready_session"

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


def get_store(settings: Settings = Depends(get_settings)) -> AuthStore:
    return get_auth_store(settings)


def _extract_session_token(request: Request) -> str | None:
    cookie_token = request.cookies.get(SESSION_COOKIE_NAME)
    if cookie_token:
        return cookie_token
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header[7:].strip() or None
    return None


def _check_csrf(request: Request, settings: Settings) -> None:
    if settings.app_env == "test":
        return
    if request.method in ("GET", "HEAD", "OPTIONS"):
        return
    # Require custom header on cookie-authenticated state-changing requests
    if SESSION_COOKIE_NAME in request.cookies:
        if request.headers.get("X-Requested-With") != "BriefReady-UI":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="CSRF verification failed. Missing X-Requested-With header.",
            )


def require_authenticated_user(
    request: Request,
    settings: Settings = Depends(get_settings),
    store: AuthStore = Depends(get_store),
) -> AuthUser:
    _check_csrf(request, settings)
    token = _extract_session_token(request)
    validated = store.validate_session(token)
    if not validated:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired or authentication required. Please log in.",
        )
    user, _ = validated
    return user


def _is_https_request(request: Request, settings: Settings) -> bool:
    forwarded_proto = request.headers.get("x-forwarded-proto", "").split(",")[0].strip().lower()
    return (
        settings.app_env == "production"
        or request.url.scheme == "https"
        or forwarded_proto == "https"
    )


@router.post(
    "/login",
    response_model=LoginResponse,
    dependencies=[Depends(enforce_rate_limit)],
)
async def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    settings: Settings = Depends(get_settings),
    store: AuthStore = Depends(get_store),
) -> LoginResponse:
    user = store.authenticate(payload.email, payload.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password. Use the Admin Access credentials or check your input.",
        )

    token, expires_at = store.create_session(user, ttl_hours=settings.auth_session_ttl_hours)
    is_https = _is_https_request(request, settings)
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        httponly=True,
        secure=is_https,
        samesite="none" if is_https else "lax",
        max_age=settings.auth_session_ttl_hours * 3600,
        path="/",
    )
    return LoginResponse(
        authenticated=True,
        user=user,
        expires_at=expires_at,
        message="Signed in successfully.",
        access_token=token,
    )


@router.post("/logout", response_model=LogoutResponse)
async def logout(
    request: Request,
    response: Response,
    settings: Settings = Depends(get_settings),
    store: AuthStore = Depends(get_store),
) -> LogoutResponse:
    token = _extract_session_token(request)
    store.revoke_session(token)
    is_https = _is_https_request(request, settings)
    response.delete_cookie(
        key=SESSION_COOKIE_NAME,
        path="/",
        secure=is_https,
        samesite="none" if is_https else "lax",
    )
    return LogoutResponse(authenticated=False, message="Signed out successfully.")


@router.get("/me", response_model=SessionStatusResponse)
async def session_status(
    request: Request,
    store: AuthStore = Depends(get_store),
) -> SessionStatusResponse:
    token = _extract_session_token(request)
    validated = store.validate_session(token)
    if not validated:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired or not authenticated. Please log in.",
        )
    user, expires_at = validated
    return SessionStatusResponse(
        authenticated=True,
        user=user,
        expires_at=expires_at,
    )
