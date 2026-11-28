from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session as DBSession

from app.config import settings
from app.database import get_db
from app.deps import get_current_session_and_account
from app.models import (
    Account,
    AccountStatusEnum,
    FacultyProfile,
    Notification,
    PasswordResetToken,
    RoleEnum,
    Session,
    StudentProfile,
)
from app.utils.email import send_email
from app.utils.security import generate_token, hash_password, hash_token, verify_password
from app.utils.storage import delete_stored_file, save_upload_file

router = APIRouter(prefix="/api/auth", tags=["auth"])


class FacultyRegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    faculty_id_number: str = Field(min_length=2, max_length=64)
    full_name: str | None = Field(default=None, max_length=150)
    department: str | None = Field(default=None, max_length=120)


class FacultyResubmitRequest(BaseModel):
    email: EmailStr
    faculty_id_number: str = Field(min_length=2, max_length=64)
    full_name: str | None = Field(default=None, max_length=150)
    department: str | None = Field(default=None, max_length=120)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str
    role: RoleEnum


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str = Field(min_length=8, max_length=128)


def _serialize_auth_user(account: Account, csrf_token: str, db: DBSession) -> dict:
    unread_count = (
        db.query(Notification)
        .filter(Notification.account_id == account.id, Notification.is_read == False)  # noqa: E712
        .count()
    )
    data = {
        "id": account.id,
        "email": account.email,
        "role": account.role.value,
        "status": account.status.value,
        "rejection_reason": account.rejection_reason,
        "suspension_reason": account.suspension_reason,
        "status_updated_unseen": account.status_updated_unseen,
        "csrf_token": csrf_token,
        "unread_notifications": unread_count,
    }
    if account.role == RoleEnum.student and account.student_profile:
        sp = account.student_profile
        data["profile"] = {
            "full_name": sp.full_name,
            "student_id_number": sp.student_id_number,
            "has_id_card_image": bool(sp.id_card_storage_path),
            "department": sp.department,
            "degree_program": sp.degree_program,
            "year_of_study": sp.year_of_study,
            "bio": sp.bio,
            "portfolio_links": sp.portfolio_links or [],
            "skills": [s.name for s in sp.skills],
        }
    elif account.role == RoleEnum.faculty and account.faculty_profile:
        fp = account.faculty_profile
        data["profile"] = {
            "faculty_id_number": fp.faculty_id_number,
            "full_name": fp.full_name,
            "department": fp.department,
        }
    elif account.role == RoleEnum.admin:
        data["profile"] = {
            "full_name": settings.ADMIN_NAME,
        }
    return data


def _create_session(response: Response, account: Account, db: DBSession) -> Session:
    session_id = generate_token(32)
    csrf_token = generate_token(24)
    expires_at = datetime.now(timezone.utc) + timedelta(hours=settings.SESSION_EXPIRE_HOURS)
    session = Session(
        id=session_id,
        account_id=account.id,
        csrf_token=csrf_token,
        expires_at=expires_at,
    )
    db.add(session)
    db.commit()
    db.refresh(session)

    response.set_cookie(
        key=settings.SESSION_COOKIE_NAME,
        value=session_id,
        httponly=True,
        samesite="lax",
        secure=settings.SESSION_COOKIE_SECURE,
        max_age=settings.SESSION_EXPIRE_HOURS * 3600,
        path="/",
    )
    return session


@router.post("/register/student", status_code=status.HTTP_201_CREATED)
async def register_student(
    full_name: str = Form(..., min_length=2, max_length=150),
    email: EmailStr = Form(...),
    student_id_number: str = Form(..., min_length=2, max_length=64),
    department: str = Form(..., min_length=2, max_length=120),
    degree_program: str = Form(..., min_length=2, max_length=120),
    year_of_study: str = Form(..., min_length=1, max_length=40),
    password: str = Form(..., min_length=8, max_length=128),
    id_card_image: UploadFile = File(...),
    db: DBSession = Depends(get_db),
):
    norm_email = email.strip().lower()
    norm_sid = student_id_number.strip()

    if db.query(Account).filter(Account.email == norm_email).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists.")
    if db.query(StudentProfile).filter(StudentProfile.student_id_number == norm_sid).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This Student ID number is already registered.")

    rel_path, _, _ = await save_upload_file(id_card_image, subdir="id_cards", images_only=True)

    account = Account(
        email=norm_email,
        password_hash=hash_password(password),
        role=RoleEnum.student,
        status=AccountStatusEnum.pending,
    )
    db.add(account)
    db.flush()

    profile = StudentProfile(
        account_id=account.id,
        full_name=full_name.strip(),
        student_id_number=norm_sid,
        id_card_storage_path=rel_path,
        department=department.strip(),
        degree_program=degree_program.strip(),
        year_of_study=year_of_study.strip(),
        bio="",
        portfolio_links=[],
    )
    db.add(profile)
    db.commit()

    return {
        "message": "Registration submitted. Your student ID is pending college admin verification.",
        "status": AccountStatusEnum.pending.value,
    }


@router.post("/register/faculty", status_code=status.HTTP_201_CREATED)
def register_faculty(payload: FacultyRegisterRequest, db: DBSession = Depends(get_db)):
    norm_email = payload.email.strip().lower()
    norm_fid = payload.faculty_id_number.strip()

    if db.query(Account).filter(Account.email == norm_email).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists.")
    if db.query(FacultyProfile).filter(FacultyProfile.faculty_id_number == norm_fid).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This Faculty ID number is already registered.")

    account = Account(
        email=norm_email,
        password_hash=hash_password(payload.password),
        role=RoleEnum.faculty,
        status=AccountStatusEnum.pending,
    )
    db.add(account)
    db.flush()

    profile = FacultyProfile(
        account_id=account.id,
        faculty_id_number=norm_fid,
        full_name=payload.full_name.strip() if payload.full_name else None,
        department=payload.department.strip() if payload.department else None,
    )
    db.add(profile)
    db.commit()

    return {
        "message": "Faculty registration submitted. Your Faculty ID is pending admin verification.",
        "status": AccountStatusEnum.pending.value,
    }


@router.post("/login")
def login(payload: LoginRequest, response: Response, db: DBSession = Depends(get_db)):
    norm_email = payload.email.strip().lower()
    account = db.query(Account).filter(Account.email == norm_email).first()
    if not account or not verify_password(payload.password, account.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")

    if account.role != payload.role:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"This account is registered as {account.role.value}, not {payload.role.value}.",
        )

    if account.status == AccountStatusEnum.suspended:
        reason = account.suspension_reason or "Your account is suspended. Contact the admin for details."
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=reason)

    session = _create_session(response, account, db)
    return _serialize_auth_user(account, session.csrf_token, db)


@router.post("/logout")
def logout(
    request: Request,
    response: Response,
    pair: tuple[Session, Account] = Depends(get_current_session_and_account),
    db: DBSession = Depends(get_db),
):
    session, _ = pair
    db.delete(session)
    db.commit()
    response.delete_cookie(key=settings.SESSION_COOKIE_NAME, path="/")
    return {"message": "Signed out successfully."}


@router.get("/me")
def get_me(
    pair: tuple[Session, Account] = Depends(get_current_session_and_account),
    db: DBSession = Depends(get_db),
):
    session, account = pair
    return _serialize_auth_user(account, session.csrf_token, db)


@router.post("/acknowledge-status")
def acknowledge_status(
    pair: tuple[Session, Account] = Depends(get_current_session_and_account),
    db: DBSession = Depends(get_db),
):
    _, account = pair
    account.status_updated_unseen = False
    db.commit()
    return {"ok": True}


@router.post("/resubmit/student")
async def resubmit_student_application(
    full_name: str = Form(..., min_length=2, max_length=150),
    email: EmailStr = Form(...),
    student_id_number: str = Form(..., min_length=2, max_length=64),
    department: str = Form(..., min_length=2, max_length=120),
    degree_program: str = Form(..., min_length=2, max_length=120),
    year_of_study: str = Form(..., min_length=1, max_length=40),
    id_card_image: UploadFile | None = File(default=None),
    pair: tuple[Session, Account] = Depends(get_current_session_and_account),
    db: DBSession = Depends(get_db),
):
    session, account = pair
    if account.role != RoleEnum.student or account.status != AccountStatusEnum.rejected:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only rejected student applications can be resubmitted.")

    norm_email = email.strip().lower()
    norm_sid = student_id_number.strip()

    existing_email = db.query(Account).filter(Account.email == norm_email, Account.id != account.id).first()
    if existing_email:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This email is already in use.")

    existing_sid = (
        db.query(StudentProfile)
        .filter(StudentProfile.student_id_number == norm_sid, StudentProfile.account_id != account.id)
        .first()
    )
    if existing_sid:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This Student ID number is already registered.")

    sp = account.student_profile
    if id_card_image is not None and id_card_image.filename:
        rel_path, _, _ = await save_upload_file(id_card_image, subdir="id_cards", images_only=True)
        delete_stored_file(sp.id_card_storage_path)
        sp.id_card_storage_path = rel_path
    elif not sp.id_card_storage_path:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please upload a clear college ID card image to resubmit.",
        )

    account.email = norm_email
    account.status = AccountStatusEnum.pending
    account.rejection_reason = None
    account.status_updated_unseen = False
    sp.full_name = full_name.strip()
    sp.student_id_number = norm_sid
    sp.department = department.strip()
    sp.degree_program = degree_program.strip()
    sp.year_of_study = year_of_study.strip()
    db.commit()

    return _serialize_auth_user(account, session.csrf_token, db)


@router.post("/resubmit/faculty")
def resubmit_faculty_application(
    payload: FacultyResubmitRequest,
    pair: tuple[Session, Account] = Depends(get_current_session_and_account),
    db: DBSession = Depends(get_db),
):
    session, account = pair
    if account.role != RoleEnum.faculty or account.status != AccountStatusEnum.rejected:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only rejected faculty applications can be resubmitted.")

    norm_email = payload.email.strip().lower()
    norm_fid = payload.faculty_id_number.strip()

    if db.query(Account).filter(Account.email == norm_email, Account.id != account.id).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This email is already in use.")
    if (
        db.query(FacultyProfile)
        .filter(FacultyProfile.faculty_id_number == norm_fid, FacultyProfile.account_id != account.id)
        .first()
    ):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This Faculty ID number is already registered.")

    fp = account.faculty_profile
    account.email = norm_email
    account.status = AccountStatusEnum.pending
    account.rejection_reason = None
    account.status_updated_unseen = False
    fp.faculty_id_number = norm_fid
    fp.full_name = payload.full_name.strip() if payload.full_name else None
    fp.department = payload.department.strip() if payload.department else None
    db.commit()

    return _serialize_auth_user(account, session.csrf_token, db)


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, db: DBSession = Depends(get_db)):
    norm_email = payload.email.strip().lower()
    account = db.query(Account).filter(Account.email == norm_email).first()
    if account:
        raw_token = generate_token(32)
        reset_entry = PasswordResetToken(
            account_id=account.id,
            token_hash=hash_token(raw_token),
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=30),
        )
        db.add(reset_entry)
        db.commit()

        reset_link = f"{settings.FRONTEND_URL.rstrip('/')}/reset-password?token={raw_token}"
        send_email(
            to_email=account.email,
            subject="SkillBridge Password Reset",
            body=(
                "We received a request to reset your SkillBridge password.\n\n"
                f"Reset link (valid for 30 minutes, single-use):\n{reset_link}\n\n"
                "If you did not request this, you can safely ignore this email."
            ),
        )
    return {"message": "If an account exists with that email, a password reset link has been sent."}


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: DBSession = Depends(get_db)):
    token_h = hash_token(payload.token)
    now = datetime.now(timezone.utc)
    entry = db.query(PasswordResetToken).filter(PasswordResetToken.token_hash == token_h).first()
    if not entry or entry.used_at is not None or entry.expires_at < now:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired password reset token.")

    account = db.query(Account).filter(Account.id == entry.account_id).first()
    if not account:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found.")

    account.password_hash = hash_password(payload.new_password)
    entry.used_at = now
    db.query(Session).filter(Session.account_id == account.id).delete()
    db.commit()

    return {"message": "Password has been reset. You can now sign in with your new password."}
