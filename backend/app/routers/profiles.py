from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, or_
from sqlalchemy.orm import Session as DBSession

from app.config import settings
from app.database import get_db
from app.deps import get_approved_account, require_student
from app.models import (
    Account,
    AccountStatusEnum,
    Category,
    Post,
    ProjectRating,
    RoleEnum,
    Skill,
    StudentProfile,
)
from app.services.cleanup import permanently_delete_student_account
from app.utils.security import verify_password

router = APIRouter(prefix="/api", tags=["profiles"])


class PortfolioLink(BaseModel):
    label: str = Field(min_length=1, max_length=60)
    url: str = Field(min_length=4, max_length=300)


class StudentProfileUpdate(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    department: str = Field(min_length=2, max_length=120)
    degree_program: str = Field(min_length=2, max_length=120)
    year_of_study: str = Field(min_length=1, max_length=40)
    bio: str = Field(default="", max_length=1500)
    portfolio_links: list[PortfolioLink] = Field(default_factory=list, max_length=10)
    skills: list[str] = Field(default_factory=list, max_length=30)


class EmailChangeRequest(BaseModel):
    new_email: EmailStr
    current_password: str = Field(min_length=1)


class AccountDeleteRequest(BaseModel):
    current_password: str = Field(min_length=1)


def get_or_create_skills(db: DBSession, skill_names: list[str]) -> list[Skill]:
    seen = set()
    result: list[Skill] = []
    for raw in skill_names:
        cleaned = " ".join(raw.strip().split())
        if not cleaned:
            continue
        key = cleaned.lower()
        if key in seen:
            continue
        seen.add(key)
        existing = db.query(Skill).filter(func.lower(Skill.name) == key).first()
        if existing:
            result.append(existing)
        else:
            new_skill = Skill(name=cleaned)
            db.add(new_skill)
            db.flush()
            result.append(new_skill)
    return result


def get_or_create_category(db: DBSession, category_name: str) -> Category:
    cleaned = " ".join(category_name.strip().split())
    if not cleaned:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Category is required.")
    existing = db.query(Category).filter(func.lower(Category.name) == cleaned.lower()).first()
    if existing:
        return existing
    cat = Category(name=cleaned)
    db.add(cat)
    db.flush()
    return cat


def _rating_summary(db: DBSession, account_id: int) -> tuple[float | None, int]:
    row = (
        db.query(func.avg(ProjectRating.stars), func.count(ProjectRating.id))
        .filter(ProjectRating.ratee_id == account_id)
        .first()
    )
    avg_val, count_val = row[0], row[1]
    if not count_val:
        return None, 0
    return round(float(avg_val), 2), int(count_val)


def serialize_public_student_profile(account: Account, db: DBSession) -> dict:
    sp = account.student_profile
    avg_rating, rating_count = _rating_summary(db, account.id)
    return {
        "account_id": account.id,
        "full_name": sp.full_name,
        "email": account.email,
        "department": sp.department,
        "degree_program": sp.degree_program,
        "year_of_study": sp.year_of_study,
        "bio": sp.bio,
        "portfolio_links": sp.portfolio_links or [],
        "skills": [s.name for s in sp.skills],
        "average_rating": avg_rating,
        "rating_count": rating_count,
    }


@router.get("/taxonomy/skills")
def list_skills(
    _: Account = Depends(get_approved_account),
    db: DBSession = Depends(get_db),
):
    skills = db.query(Skill).order_by(func.lower(Skill.name)).all()
    return [{"id": s.id, "name": s.name} for s in skills]


@router.get("/taxonomy/categories")
def list_categories(
    _: Account = Depends(get_approved_account),
    db: DBSession = Depends(get_db),
):
    categories = db.query(Category).order_by(func.lower(Category.name)).all()
    return [{"id": c.id, "name": c.name} for c in categories]


@router.get("/profiles/students")
def list_approved_students(
    q: str = Query(default="", max_length=120),
    _: Account = Depends(get_approved_account),
    db: DBSession = Depends(get_db),
):
    """
    Searchable directory of approved student profiles.
    Accessible to approved students, approved faculty, and admin.
    Never exposes private student_id_number or id_card_storage_path.
    """
    query = (
        db.query(Account)
        .join(StudentProfile, StudentProfile.account_id == Account.id)
        .filter(Account.role == RoleEnum.student, Account.status == AccountStatusEnum.approved)
    )
    term = q.strip()
    if term:
        like_term = f"%{term}%"
        query = query.filter(
            or_(
                StudentProfile.full_name.ilike(like_term),
                StudentProfile.department.ilike(like_term),
                StudentProfile.degree_program.ilike(like_term),
                StudentProfile.bio.ilike(like_term),
                Account.email.ilike(like_term),
                StudentProfile.skills.any(Skill.name.ilike(like_term)),
            )
        )

    students = query.order_by(StudentProfile.full_name.asc()).all()
    return [serialize_public_student_profile(acc, db) for acc in students]


@router.get("/profiles/students/{account_id}")
def get_student_profile(
    account_id: int,
    _: Account = Depends(get_approved_account),
    db: DBSession = Depends(get_db),
):
    account = (
        db.query(Account)
        .filter(
            Account.id == account_id,
            Account.role == RoleEnum.student,
            Account.status == AccountStatusEnum.approved,
        )
        .first()
    )
    if not account or not account.student_profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student profile not found.")

    data = serialize_public_student_profile(account, db)
    posts = (
        db.query(Post)
        .filter(Post.author_id == account.id, Post.is_hidden == False)  # noqa: E712
        .order_by(Post.created_at.desc())
        .all()
    )
    data["posts"] = [
        {
            "id": p.id,
            "post_type": p.post_type.value,
            "title": p.title,
            "description": p.description,
            "category": p.category.name if p.category else "",
            "skills": [s.name for s in p.skills],
            "deadline": p.deadline.isoformat() if p.deadline else None,
            "status": p.status,
            "created_at": p.created_at.isoformat(),
        }
        for p in posts
    ]
    return data


@router.put("/profiles/me")
def update_my_student_profile(
    payload: StudentProfileUpdate,
    account: Account = Depends(require_student),
    db: DBSession = Depends(get_db),
):
    sp = account.student_profile
    sp.full_name = payload.full_name.strip()
    sp.department = payload.department.strip()
    sp.degree_program = payload.degree_program.strip()
    sp.year_of_study = payload.year_of_study.strip()
    sp.bio = payload.bio.strip()
    sp.portfolio_links = [link.model_dump() for link in payload.portfolio_links]
    sp.skills = get_or_create_skills(db, payload.skills)
    db.commit()
    db.refresh(sp)

    return serialize_public_student_profile(account, db)


@router.put("/profiles/me/email")
def change_my_email(
    payload: EmailChangeRequest,
    account: Account = Depends(require_student),
    db: DBSession = Depends(get_db),
):
    if not verify_password(payload.current_password, account.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect.")

    norm_email = payload.new_email.strip().lower()
    if norm_email == account.email:
        return {"email": account.email, "message": "Email unchanged."}

    if db.query(Account).filter(Account.email == norm_email, Account.id != account.id).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This email is already registered.")

    account.email = norm_email
    db.commit()
    return {"email": account.email, "message": "Email updated. Use this email on your next sign-in."}


@router.delete("/profiles/me")
def delete_my_account(
    payload: AccountDeleteRequest,
    response: Response,
    account: Account = Depends(require_student),
    db: DBSession = Depends(get_db),
):
    if not verify_password(payload.current_password, account.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect.")

    permanently_delete_student_account(db, account)
    response.delete_cookie(key=settings.SESSION_COOKIE_NAME, path="/")
    return {"message": "Your account and all associated data have been permanently deleted."}
