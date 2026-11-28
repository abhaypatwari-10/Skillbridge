from datetime import datetime, timezone
from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session as DBSession

from app.config import settings
from app.database import get_db
from app.models import Account, AccountStatusEnum, RoleEnum, Session


SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


def get_current_session_and_account(
    request: Request,
    db: DBSession = Depends(get_db),
) -> tuple[Session, Account]:
    session_id = request.cookies.get(settings.SESSION_COOKIE_NAME)
    if not session_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")

    session = db.query(Session).filter(Session.id == session_id).first()
    if not session or session.expires_at < datetime.now(timezone.utc):
        if session:
            db.delete(session)
            db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired. Please sign in again.")

    if request.method not in SAFE_METHODS:
        csrf_header = request.headers.get("X-CSRF-Token")
        if not csrf_header or csrf_header != session.csrf_token:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid or missing CSRF token.")

    account = db.query(Account).filter(Account.id == session.account_id).first()
    if not account:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account not found.")

    if account.status == AccountStatusEnum.suspended:
        reason = account.suspension_reason or "Your account is suspended. Contact the admin for details."
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=reason)

    return session, account


def get_current_account(
    pair: tuple[Session, Account] = Depends(get_current_session_and_account),
) -> Account:
    return pair[1]


def get_approved_account(
    account: Account = Depends(get_current_account),
) -> Account:
    if account.status != AccountStatusEnum.approved:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account must be verified and approved by the college admin to access this resource.",
        )
    return account


def require_student(account: Account = Depends(get_approved_account)) -> Account:
    if account.role != RoleEnum.student:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Student access required.")
    return account


def require_student_or_faculty(account: Account = Depends(get_approved_account)) -> Account:
    if account.role not in (RoleEnum.student, RoleEnum.faculty):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Student or faculty access required.")
    return account


def require_admin(account: Account = Depends(get_approved_account)) -> Account:
    if account.role != RoleEnum.admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required.")
    return account
