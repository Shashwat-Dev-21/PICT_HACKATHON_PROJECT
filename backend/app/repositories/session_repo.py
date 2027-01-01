from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.entities import AuthenticationSession, PasswordResetToken


class SessionRepository:
    def __init__(self, db: Session):
        self.db = db

    def create(self, session: AuthenticationSession) -> AuthenticationSession:
        self.db.add(session)
        self.db.flush()
        return session

    def get_by_identifier(self, token_identifier: str) -> AuthenticationSession | None:
        stmt = select(AuthenticationSession).where(
            AuthenticationSession.token_identifier == token_identifier
        )
        return self.db.scalar(stmt)

    def revoke_by_identifier(self, token_identifier: str) -> None:
        session = self.get_by_identifier(token_identifier)
        if session and session.revoked_at is None:
            session.revoked_at = datetime.now(timezone.utc)
            self.db.flush()

    def revoke_all_for_user(self, user_id: UUID) -> None:
        stmt = select(AuthenticationSession).where(
            AuthenticationSession.user_id == user_id,
            AuthenticationSession.revoked_at.is_(None),
        )
        now = datetime.now(timezone.utc)
        for session in self.db.scalars(stmt).all():
            session.revoked_at = now
        self.db.flush()

    def create_reset_token(self, token: PasswordResetToken) -> PasswordResetToken:
        self.db.add(token)
        self.db.flush()
        return token

    def get_valid_reset_token(self, token_hash: str) -> PasswordResetToken | None:
        now = datetime.now(timezone.utc)
        stmt = select(PasswordResetToken).where(
            PasswordResetToken.token_hash == token_hash,
            PasswordResetToken.used_at.is_(None),
        )
        token = self.db.scalar(stmt)
        if token is None:
            return None
        expires = token.expires_at
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=timezone.utc)
        if expires < now:
            return None
        return token
