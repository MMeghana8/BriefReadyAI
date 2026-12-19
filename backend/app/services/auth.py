import argparse
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
from pathlib import Path
import secrets
import sqlite3
from threading import Lock
from typing import Optional, Tuple

from app.core.config import Settings, get_settings
from app.schemas.auth import AuthUser

PBKDF2_ITERATIONS = 310_000
_PROCESS_FALLBACK_SECRET = secrets.token_hex(32)


def hash_password(password: str, salt_hex: Optional[str] = None) -> Tuple[str, str]:
    """Hash a password with PBKDF2-SHA256 and a random 16-byte salt."""
    salt = salt_hex or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        bytes.fromhex(salt),
        PBKDF2_ITERATIONS,
    ).hex()
    return salt, digest


def verify_password(password: str, salt_hex: str, expected_hash: str) -> bool:
    """Verify a password against a stored salted PBKDF2-SHA256 hash in constant time."""
    try:
        _, candidate = hash_password(password, salt_hex=salt_hex)
        return hmac.compare_digest(candidate, expected_hash)
    except (ValueError, TypeError):
        return False


class AuthStore:
    """SQLite-backed user authentication and revocable HMAC-signed session store."""

    def __init__(self, db_path: Path, signing_secret: str) -> None:
        self.db_path = db_path
        self.signing_secret = signing_secret
        self._lock = Lock()
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(str(self.db_path), check_same_thread=False)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_schema(self) -> None:
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS users (
                    email TEXT PRIMARY KEY,
                    display_name TEXT NOT NULL,
                    role TEXT NOT NULL,
                    password_salt TEXT NOT NULL,
                    password_hash TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS sessions (
                    session_id TEXT PRIMARY KEY,
                    user_email TEXT NOT NULL,
                    expires_at TEXT NOT NULL,
                    revoked INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (user_email) REFERENCES users (email)
                )
                """
            )
            conn.commit()

    def seed_demo_user(self, settings: Settings) -> None:
        """
        Idempotently ensure the admin access user exists without duplicates.
        Uses salted PBKDF2-SHA256 hash from settings (never stores plaintext).
        """
        email = settings.admin_demo_email.strip().lower()
        now = datetime.now(timezone.utc).isoformat()

        if settings.admin_demo_password.strip():
            salt_hex, pw_hash = hash_password(settings.admin_demo_password)
        else:
            salt_hex = settings.admin_demo_password_salt
            pw_hash = settings.admin_demo_password_hash

        with self._lock, self._connect() as conn:
            existing = conn.execute(
                "SELECT email FROM users WHERE email = ?", (email,)
            ).fetchone()
            if existing is None:
                conn.execute(
                    """
                    INSERT INTO users (
                        email, display_name, role, password_salt, password_hash, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        email,
                        settings.admin_demo_name,
                        settings.admin_demo_role,
                        salt_hex,
                        pw_hash,
                        now,
                        now,
                    ),
                )
            elif settings.admin_demo_password.strip():
                conn.execute(
                    """
                    UPDATE users
                    SET password_salt = ?, password_hash = ?, updated_at = ?
                    WHERE email = ?
                    """,
                    (salt_hex, pw_hash, now, email),
                )
            conn.commit()

    def reset_user_password(self, email: str, new_password: str) -> bool:
        """Rotate/reset a user's password hash and revoke existing active sessions."""
        norm_email = email.strip().lower()
        salt_hex, pw_hash = hash_password(new_password)
        now = datetime.now(timezone.utc).isoformat()
        with self._lock, self._connect() as conn:
            cur = conn.execute(
                """
                UPDATE users
                SET password_salt = ?, password_hash = ?, updated_at = ?
                WHERE email = ?
                """,
                (salt_hex, pw_hash, now, norm_email),
            )
            conn.execute(
                "UPDATE sessions SET revoked = 1 WHERE user_email = ?",
                (norm_email,),
            )
            conn.commit()
            return cur.rowcount > 0

    def authenticate(self, email: str, password: str) -> Optional[AuthUser]:
        norm_email = email.strip().lower()
        with self._lock, self._connect() as conn:
            row = conn.execute(
                """
                SELECT email, display_name, role, password_salt, password_hash
                FROM users
                WHERE email = ?
                """,
                (norm_email,),
            ).fetchone()

        if row is None:
            return None
        if not verify_password(password, row["password_salt"], row["password_hash"]):
            return None
        return AuthUser(
            email=row["email"],
            display_name=row["display_name"],
            role=row["role"],
        )

    def _sign_session_id(self, session_id: str) -> str:
        sig = hmac.new(
            self.signing_secret.encode("utf-8"),
            session_id.encode("utf-8"),
            hashlib.sha256,
        ).hexdigest()
        return f"{session_id}.{sig}"

    def _unsign_session_token(self, token: str) -> Optional[str]:
        if not token or "." not in token:
            return None
        session_id, sig = token.rsplit(".", 1)
        expected = hmac.new(
            self.signing_secret.encode("utf-8"),
            session_id.encode("utf-8"),
            hashlib.sha256,
        ).hexdigest()
        if not hmac.compare_digest(sig, expected):
            return None
        return session_id

    def create_session(self, user: AuthUser, ttl_hours: int) -> Tuple[str, str]:
        session_id = secrets.token_urlsafe(32)
        now = datetime.now(timezone.utc)
        expires_at = (now + timedelta(hours=ttl_hours)).isoformat()

        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO sessions (session_id, user_email, expires_at, revoked, created_at)
                VALUES (?, ?, ?, 0, ?)
                """,
                (session_id, user.email, expires_at, now.isoformat()),
            )
            conn.commit()

        return self._sign_session_id(session_id), expires_at

    def validate_session(self, token: Optional[str]) -> Optional[Tuple[AuthUser, str]]:
        if not token:
            return None
        session_id = self._unsign_session_token(token)
        if not session_id:
            return None

        with self._lock, self._connect() as conn:
            row = conn.execute(
                """
                SELECT s.session_id, s.expires_at, s.revoked,
                       u.email, u.display_name, u.role
                FROM sessions s
                JOIN users u ON u.email = s.user_email
                WHERE s.session_id = ?
                """,
                (session_id,),
            ).fetchone()

        if row is None or row["revoked"]:
            return None

        try:
            expires_dt = datetime.fromisoformat(row["expires_at"])
        except ValueError:
            return None

        if expires_dt <= datetime.now(timezone.utc):
            return None

        user = AuthUser(
            email=row["email"],
            display_name=row["display_name"],
            role=row["role"],
        )
        return user, row["expires_at"]

    def revoke_session(self, token: Optional[str]) -> None:
        if not token:
            return
        session_id = self._unsign_session_token(token)
        if not session_id:
            return
        with self._lock, self._connect() as conn:
            conn.execute(
                "UPDATE sessions SET revoked = 1 WHERE session_id = ?",
                (session_id,),
            )
            conn.commit()


_auth_store_lock = Lock()
_auth_store: Optional[AuthStore] = None
_auth_store_key: Optional[Tuple[str, str]] = None


def _resolve_db_path(settings: Settings) -> Path:
    raw = Path(settings.auth_db_path)
    if raw.is_absolute():
        return raw
    backend_root = Path(__file__).resolve().parents[2]
    return backend_root / raw


def _resolve_signing_secret(settings: Settings) -> str:
    if settings.auth_session_secret.strip():
        return settings.auth_session_secret.strip()
    if settings.gemini_api_key.strip():
        # Derive a stable signing key in environments without explicit AUTH_SESSION_SECRET
        return hashlib.sha256(
            f"briefready-session:{settings.gemini_api_key}".encode("utf-8")
        ).hexdigest()
    return _PROCESS_FALLBACK_SECRET


def get_auth_store(settings: Optional[Settings] = None) -> AuthStore:
    global _auth_store, _auth_store_key
    cfg = settings or get_settings()
    db_path = _resolve_db_path(cfg)
    secret = _resolve_signing_secret(cfg)
    key = (str(db_path), secret)
    with _auth_store_lock:
        if _auth_store is None or _auth_store_key != key:
            store = AuthStore(db_path=db_path, signing_secret=secret)
            store.seed_demo_user(cfg)
            _auth_store = store
            _auth_store_key = key
        return _auth_store


def reset_auth_store_cache() -> None:
    global _auth_store, _auth_store_key
    with _auth_store_lock:
        _auth_store = None
        _auth_store_key = None


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="BriefReady AI Auth Maintenance")
    parser.add_argument(
        "--reset-admin-password",
        required=True,
        help="New password to set for the admin access account",
    )
    args = parser.parse_args()
    cfg = get_settings()
    store = get_auth_store(cfg)
    updated = store.reset_user_password(cfg.admin_demo_email, args.reset_admin_password)
    print("Admin password reset:" if updated else "Admin user not found", cfg.admin_demo_email)
