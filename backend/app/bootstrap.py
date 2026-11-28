from sqlalchemy import text
from sqlalchemy.orm import Session as DBSession

from app.config import settings
from app.database import Base, SessionLocal, engine
from app.models import Account, AccountStatusEnum, RoleEnum
from app.utils.security import hash_password


def init_db() -> None:
    Base.metadata.create_all(bind=engine)
    # Idempotent column migrations for existing databases
    with engine.begin() as conn:
        conn.execute(
            text("ALTER TABLE posts ADD COLUMN IF NOT EXISTS portfolio_links JSONB NOT NULL DEFAULT '[]'::jsonb;")
        )
        conn.execute(
            text("ALTER TABLE post_attachments ADD COLUMN IF NOT EXISTS media_kind VARCHAR(20) NOT NULL DEFAULT 'document';")
        )


def bootstrap_admin(db: DBSession | None = None) -> None:
    close_after = False
    if db is None:
        db = SessionLocal()
        close_after = True
    try:
        admin_email = settings.ADMIN_EMAIL.strip().lower()
        existing = db.query(Account).filter(Account.role == RoleEnum.admin).first()
        if not existing:
            admin = Account(
                email=admin_email,
                password_hash=hash_password(settings.ADMIN_PASSWORD),
                role=RoleEnum.admin,
                status=AccountStatusEnum.approved,
            )
            db.add(admin)
            db.commit()
    finally:
        if close_after:
            db.close()
