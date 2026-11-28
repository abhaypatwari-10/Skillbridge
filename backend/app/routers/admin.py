from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, or_
from sqlalchemy.orm import Session as DBSession

from app.database import get_db
from app.deps import require_admin
from app.models import (
    Account,
    AccountStatusEnum,
    Category,
    ChatReport,
    FacultyProfile,
    Post,
    PostTypeEnum,
    ReportStatusEnum,
    RoleEnum,
    Session,
    Skill,
    StudentProfile,
    post_skills,
    student_skills,
)
from app.services.cleanup import purge_user_posts_and_chats
from app.utils.email import send_email
from app.utils.storage import delete_stored_file, resolve_stored_file

router = APIRouter(prefix="/api/admin", tags=["admin"])


class RejectRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=1000)


class SuspendRequest(BaseModel):
    reason: str | None = Field(default=None, max_length=1000)


class SkillRenameRequest(BaseModel):
    name: str = Field(min_length=1, max_length=80)


@router.get("/overview")
def get_admin_overview(
    _: Account = Depends(require_admin),
    db: DBSession = Depends(get_db),
):
    pending_registrations = (
        db.query(Account)
        .filter(Account.role.in_([RoleEnum.student, RoleEnum.faculty]), Account.status == AccountStatusEnum.pending)
        .count()
    )
    new_chat_reports = db.query(ChatReport).filter(ChatReport.status == ReportStatusEnum.pending).count()
    active_posts = db.query(Post).filter(Post.is_hidden == False, Post.status.in_(["open", "in_progress"])).count()  # noqa: E712
    student_accounts = db.query(Account).filter(Account.role == RoleEnum.student).count()

    # Aggregate campus charts (no individual student rankings)
    popular_skills_rows = (
        db.query(Skill.name, func.count(post_skills.c.post_id).label("post_count"))
        .join(post_skills, Skill.id == post_skills.c.skill_id)
        .group_by(Skill.id, Skill.name)
        .order_by(func.count(post_skills.c.post_id).desc())
        .limit(8)
        .all()
    )
    popular_skills = [{"name": name, "count": count} for name, count in popular_skills_rows]

    category_rows = (
        db.query(Category.name, func.count(Post.id).label("post_count"))
        .join(Post, Post.category_id == Category.id)
        .group_by(Category.id, Category.name)
        .order_by(func.count(Post.id).desc())
        .limit(8)
        .all()
    )
    service_categories = [{"name": name, "count": count} for name, count in category_rows]

    completed_projects_count = (
        db.query(Post)
        .filter(Post.post_type == PostTypeEnum.project_request, Post.status == "completed")
        .count()
    )
    in_progress_projects_count = (
        db.query(Post)
        .filter(Post.post_type == PostTypeEnum.project_request, Post.status == "in_progress")
        .count()
    )
    open_projects_count = (
        db.query(Post)
        .filter(Post.post_type == PostTypeEnum.project_request, Post.status == "open")
        .count()
    )

    return {
        "counts": {
            "pending_registrations": pending_registrations,
            "new_chat_reports": new_chat_reports,
            "active_posts": active_posts,
            "student_accounts": student_accounts,
        },
        "charts": {
            "popular_skills": popular_skills,
            "service_categories": service_categories,
            "project_outcomes": [
                {"label": "Completed", "count": completed_projects_count},
                {"label": "In Progress", "count": in_progress_projects_count},
                {"label": "Open", "count": open_projects_count},
            ],
        },
    }


@router.get("/verifications")
def list_pending_verifications(
    _: Account = Depends(require_admin),
    db: DBSession = Depends(get_db),
):
    pending_accounts = (
        db.query(Account)
        .filter(Account.role.in_([RoleEnum.student, RoleEnum.faculty]), Account.status == AccountStatusEnum.pending)
        .order_by(Account.created_at.asc())
        .all()
    )
    results = []
    for acc in pending_accounts:
        item = {
            "account_id": acc.id,
            "email": acc.email,
            "role": acc.role.value,
            "created_at": acc.created_at.isoformat(),
        }
        if acc.role == RoleEnum.student and acc.student_profile:
            sp = acc.student_profile
            item.update(
                {
                    "full_name": sp.full_name,
                    "id_number": sp.student_id_number,
                    "department": sp.department,
                    "degree_program": sp.degree_program,
                    "year_of_study": sp.year_of_study,
                    "has_id_card_image": bool(sp.id_card_storage_path),
                }
            )
        elif acc.role == RoleEnum.faculty and acc.faculty_profile:
            fp = acc.faculty_profile
            item.update(
                {
                    "full_name": fp.full_name or "Faculty Applicant",
                    "id_number": fp.faculty_id_number,
                    "department": fp.department or "",
                    "has_id_card_image": False,
                }
            )
        results.append(item)
    return results


@router.get("/verifications/{account_id}/id-card")
def get_student_id_card_image(
    account_id: int,
    _: Account = Depends(require_admin),
    db: DBSession = Depends(get_db),
):
    sp = db.query(StudentProfile).filter(StudentProfile.account_id == account_id).first()
    if not sp or not sp.id_card_storage_path:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="ID card image not available.")
    file_path = resolve_stored_file(sp.id_card_storage_path)
    return FileResponse(path=file_path)


def _delete_student_id_card_if_present(account: Account) -> None:
    if account.role == RoleEnum.student and account.student_profile and account.student_profile.id_card_storage_path:
        delete_stored_file(account.student_profile.id_card_storage_path)
        account.student_profile.id_card_storage_path = None


@router.post("/verifications/{account_id}/approve")
def approve_account(
    account_id: int,
    _: Account = Depends(require_admin),
    db: DBSession = Depends(get_db),
):
    acc = db.query(Account).filter(Account.id == account_id, Account.role != RoleEnum.admin).first()
    if not acc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found.")

    acc.status = AccountStatusEnum.approved
    acc.rejection_reason = None
    acc.status_updated_unseen = True
    _delete_student_id_card_if_present(acc)
    db.commit()

    send_email(
        to_email=acc.email,
        subject="SkillBridge Account Approved",
        body=(
            "Good news! Your SkillBridge campus account has been verified and approved by the college administrator.\n"
            "You can now sign in and access your SkillBridge dashboard."
        ),
    )
    return {"message": "Account approved and ID card image deleted."}


@router.post("/verifications/{account_id}/reject")
def reject_account(
    account_id: int,
    payload: RejectRequest,
    _: Account = Depends(require_admin),
    db: DBSession = Depends(get_db),
):
    acc = db.query(Account).filter(Account.id == account_id, Account.role != RoleEnum.admin).first()
    if not acc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found.")

    acc.status = AccountStatusEnum.rejected
    acc.rejection_reason = payload.reason.strip()
    acc.status_updated_unseen = True
    _delete_student_id_card_if_present(acc)
    db.commit()

    send_email(
        to_email=acc.email,
        subject="SkillBridge Verification Update",
        body=(
            "Your SkillBridge registration was not approved.\n\n"
            f"Reason: {acc.rejection_reason}\n\n"
            "You can sign in to view the reason, correct your details or upload a clearer ID card image, and resubmit."
        ),
    )
    return {"message": "Account rejected with reason and ID card image deleted."}


@router.get("/accounts")
def list_managed_accounts(
    q: str = Query(default="", max_length=120),
    role: str = Query(default="student"),
    status_filter: str = Query(default=""),
    _: Account = Depends(require_admin),
    db: DBSession = Depends(get_db),
):
    query = db.query(Account).filter(Account.role != RoleEnum.admin)
    if role in (RoleEnum.student.value, RoleEnum.faculty.value):
        query = query.filter(Account.role == RoleEnum(role))
    if status_filter in [s.value for s in AccountStatusEnum]:
        query = query.filter(Account.status == AccountStatusEnum(status_filter))

    accounts = query.order_by(Account.created_at.desc()).all()
    term = q.strip().lower()
    results = []
    for acc in accounts:
        if acc.role == RoleEnum.student and acc.student_profile:
            sp = acc.student_profile
            name = sp.full_name
            id_num = sp.student_id_number
            dept = sp.department
        elif acc.role == RoleEnum.faculty and acc.faculty_profile:
            fp = acc.faculty_profile
            name = fp.full_name or acc.email
            id_num = fp.faculty_id_number
            dept = fp.department or ""
        else:
            continue

        if term and not (
            term in name.lower()
            or term in acc.email.lower()
            or term in id_num.lower()
            or term in dept.lower()
        ):
            continue

        results.append(
            {
                "account_id": acc.id,
                "email": acc.email,
                "role": acc.role.value,
                "status": acc.status.value,
                "full_name": name,
                "id_number": id_num,
                "department": dept,
                "rejection_reason": acc.rejection_reason,
                "suspension_reason": acc.suspension_reason,
                "created_at": acc.created_at.isoformat(),
            }
        )
    return results


@router.post("/accounts/{account_id}/suspend")
def suspend_account(
    account_id: int,
    payload: SuspendRequest,
    _: Account = Depends(require_admin),
    db: DBSession = Depends(get_db),
):
    acc = db.query(Account).filter(Account.id == account_id, Account.role != RoleEnum.admin).first()
    if not acc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found.")

    acc.status = AccountStatusEnum.suspended
    acc.suspension_reason = payload.reason.strip() if payload.reason and payload.reason.strip() else None
    purge_user_posts_and_chats(db, acc.id)
    db.query(Session).filter(Session.account_id == acc.id).delete(synchronize_session=False)
    db.commit()
    return {"message": "Account suspended and all posts/conversations permanently deleted."}


@router.post("/accounts/{account_id}/reactivate")
def reactivate_account(
    account_id: int,
    _: Account = Depends(require_admin),
    db: DBSession = Depends(get_db),
):
    acc = db.query(Account).filter(Account.id == account_id, Account.role != RoleEnum.admin).first()
    if not acc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found.")
    if acc.status != AccountStatusEnum.suspended:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only suspended accounts can be reactivated.")

    acc.status = AccountStatusEnum.approved
    acc.suspension_reason = None
    db.commit()
    return {"message": "Account reactivated."}


@router.get("/posts")
def list_all_posts_admin(
    q: str = Query(default="", max_length=120),
    _: Account = Depends(require_admin),
    db: DBSession = Depends(get_db),
):
    query = db.query(Post).order_by(Post.created_at.desc())
    term = q.strip()
    if term:
        like_term = f"%{term}%"
        query = query.filter(
            or_(
                Post.title.ilike(like_term),
                Post.description.ilike(like_term),
                Post.category.has(Category.name.ilike(like_term)),
            )
        )
    posts = query.all()
    return [
        {
            "id": p.id,
            "author_id": p.author_id,
            "author_name": p.author.student_profile.full_name if p.author and p.author.student_profile else "Student",
            "post_type": p.post_type.value,
            "title": p.title,
            "category": p.category.name if p.category else "",
            "skills": [s.name for s in p.skills],
            "status": p.status,
            "is_hidden": p.is_hidden,
            "created_at": p.created_at.isoformat(),
        }
        for p in posts
    ]


@router.post("/posts/{post_id}/hide")
def toggle_hide_post(
    post_id: int,
    _: Account = Depends(require_admin),
    db: DBSession = Depends(get_db),
):
    post = db.query(Post).filter(Post.id == post_id).first()
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")
    post.is_hidden = not post.is_hidden
    db.commit()
    return {"id": post.id, "is_hidden": post.is_hidden}


@router.delete("/posts/{post_id}")
def admin_remove_post(
    post_id: int,
    _: Account = Depends(require_admin),
    db: DBSession = Depends(get_db),
):
    post = db.query(Post).filter(Post.id == post_id).first()
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")
    for att in post.attachments:
        delete_stored_file(att.storage_path)
    db.delete(post)
    db.commit()
    return {"message": "Post permanently removed."}


def _brief_profile(acc: Account | None) -> dict | None:
    if not acc:
        return None
    if acc.role == RoleEnum.student and acc.student_profile:
        sp = acc.student_profile
        return {
            "account_id": acc.id,
            "role": acc.role.value,
            "status": acc.status.value,
            "full_name": sp.full_name,
            "email": acc.email,
            "department": sp.department,
            "degree_program": sp.degree_program,
            "year_of_study": sp.year_of_study,
        }
    if acc.role == RoleEnum.faculty and acc.faculty_profile:
        fp = acc.faculty_profile
        return {
            "account_id": acc.id,
            "role": acc.role.value,
            "status": acc.status.value,
            "full_name": fp.full_name or acc.email,
            "email": acc.email,
            "department": fp.department or "",
        }
    return {"account_id": acc.id, "role": acc.role.value, "email": acc.email}


@router.get("/reports")
def list_chat_reports(
    _: Account = Depends(require_admin),
    db: DBSession = Depends(get_db),
):
    reports = db.query(ChatReport).order_by(ChatReport.created_at.desc()).all()
    results = []
    for r in reports:
        reporter = db.query(Account).filter(Account.id == r.reporter_id).first()
        reported = db.query(Account).filter(Account.id == r.reported_user_id).first()
        results.append(
            {
                "id": r.id,
                "status": r.status.value,
                "reason_category": r.reason_category,
                "reason_details": r.reason_details,
                "reported_message_id": r.reported_message_id,
                "reporter": _brief_profile(reporter),
                "reported_user": _brief_profile(reported),
                "created_at": r.created_at.isoformat(),
                "resolved_at": r.resolved_at.isoformat() if r.resolved_at else None,
            }
        )
    return results


@router.get("/reports/{report_id}")
def get_chat_report_detail(
    report_id: int,
    _: Account = Depends(require_admin),
    db: DBSession = Depends(get_db),
):
    r = db.query(ChatReport).filter(ChatReport.id == report_id).first()
    if not r:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found.")

    reporter = db.query(Account).filter(Account.id == r.reporter_id).first()
    reported = db.query(Account).filter(Account.id == r.reported_user_id).first()
    return {
        "id": r.id,
        "status": r.status.value,
        "reason_category": r.reason_category,
        "reason_details": r.reason_details,
        "reported_message_id": r.reported_message_id,
        "reporter": _brief_profile(reporter),
        "reported_user": _brief_profile(reported),
        "snapshot_messages": r.snapshot_messages or [],
        "created_at": r.created_at.isoformat(),
        "resolved_at": r.resolved_at.isoformat() if r.resolved_at else None,
    }


@router.post("/reports/{report_id}/dismiss")
def dismiss_chat_report(
    report_id: int,
    _: Account = Depends(require_admin),
    db: DBSession = Depends(get_db),
):
    r = db.query(ChatReport).filter(ChatReport.id == report_id).first()
    if not r:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found.")
    r.status = ReportStatusEnum.dismissed
    r.resolved_at = datetime.now(timezone.utc)
    db.commit()
    return {"message": "Report dismissed."}


@router.post("/reports/{report_id}/suspend")
def suspend_from_report(
    report_id: int,
    payload: SuspendRequest,
    _: Account = Depends(require_admin),
    db: DBSession = Depends(get_db),
):
    r = db.query(ChatReport).filter(ChatReport.id == report_id).first()
    if not r:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found.")

    reported = db.query(Account).filter(Account.id == r.reported_user_id, Account.role != RoleEnum.admin).first()
    if reported:
        reported.status = AccountStatusEnum.suspended
        reported.suspension_reason = payload.reason.strip() if payload.reason and payload.reason.strip() else None
        purge_user_posts_and_chats(db, reported.id)
        db.query(Session).filter(Session.account_id == reported.id).delete(synchronize_session=False)

    r.status = ReportStatusEnum.suspended
    r.resolved_at = datetime.now(timezone.utc)
    db.commit()
    return {"message": "Reported account suspended and report resolved."}


@router.get("/skills")
def admin_list_skills(
    _: Account = Depends(require_admin),
    db: DBSession = Depends(get_db),
):
    skills = db.query(Skill).order_by(func.lower(Skill.name)).all()
    return [{"id": s.id, "name": s.name} for s in skills]


@router.put("/skills/{skill_id}")
def admin_rename_skill(
    skill_id: int,
    payload: SkillRenameRequest,
    _: Account = Depends(require_admin),
    db: DBSession = Depends(get_db),
):
    skill = db.query(Skill).filter(Skill.id == skill_id).first()
    if not skill:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Skill not found.")

    cleaned = " ".join(payload.name.strip().split())
    if not cleaned:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Skill name cannot be empty.")

    duplicate = db.query(Skill).filter(func.lower(Skill.name) == cleaned.lower(), Skill.id != skill_id).first()
    if duplicate:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"Skill '{duplicate.name}' already exists.")

    skill.name = cleaned
    db.commit()
    return {"id": skill.id, "name": skill.name}


@router.delete("/skills/{skill_id}")
def admin_delete_skill(
    skill_id: int,
    _: Account = Depends(require_admin),
    db: DBSession = Depends(get_db),
):
    skill = db.query(Skill).filter(Skill.id == skill_id).first()
    if not skill:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Skill not found.")

    db.execute(student_skills.delete().where(student_skills.c.skill_id == skill_id))
    db.execute(post_skills.delete().where(post_skills.c.skill_id == skill_id))
    db.delete(skill)
    db.commit()
    return {"message": "Skill removed."}
