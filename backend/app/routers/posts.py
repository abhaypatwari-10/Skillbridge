import json
from datetime import date
from pathlib import Path
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, or_
from sqlalchemy.orm import Session as DBSession

from app.database import get_db
from app.deps import get_approved_account, require_student
from app.models import (
    Account,
    AccountStatusEnum,
    Category,
    Conversation,
    Post,
    PostAttachment,
    PostTypeEnum,
    ProjectRating,
    RoleEnum,
    Skill,
    StudentProfile,
)
from app.routers.profiles import get_or_create_category, get_or_create_skills
from app.services.recommendations import score_posts_for_student
from app.utils.storage import (
    classify_media_kind,
    delete_stored_file,
    resolve_stored_file,
    save_upload_file,
    validate_external_url,
)

router = APIRouter(prefix="/api/posts", tags=["posts"])

VALID_PROJECT_STATUSES = {"open", "in_progress", "completed"}
VALID_SERVICE_STATUSES = {"open", "closed"}


class PostStatusUpdate(BaseModel):
    status: str


class ProjectRatingCreate(BaseModel):
    ratee_id: int
    stars: int = Field(ge=1, le=5)


def _parse_skills_input(raw_skills: str) -> list[str]:
    raw_skills = raw_skills.strip()
    if not raw_skills:
        return []
    if raw_skills.startswith("["):
        try:
            parsed = json.loads(raw_skills)
            if isinstance(parsed, list):
                return [str(x).strip() for x in parsed if str(x).strip()]
        except json.JSONDecodeError:
            pass
    return [x.strip() for x in raw_skills.split(",") if x.strip()]


def _parse_portfolio_links(raw_links: str) -> list[dict]:
    raw_links = (raw_links or "").strip()
    if not raw_links:
        return []
    try:
        parsed = json.loads(raw_links)
    except json.JSONDecodeError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid portfolio links format.")
    if not isinstance(parsed, list):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Portfolio links must be a list.")
    if len(parsed) > 10:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Maximum 10 external links per post.")

    cleaned: list[dict] = []
    for item in parsed:
        if not isinstance(item, dict):
            continue
        url = str(item.get("url", "")).strip()
        label = str(item.get("label", "")).strip()
        if not url and not label:
            continue
        if not url:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="External link URL cannot be empty.")
        valid_url = validate_external_url(url)
        cleaned.append({"label": (label or valid_url)[:80], "url": valid_url[:400]})
    return cleaned


def _serialize_post(post: Post, db: DBSession | None = None) -> dict:
    sp = post.author.student_profile if post.author else None
    author_name = sp.full_name if sp else "Student"
    avg_rating = None
    rating_count = 0
    if db is not None and post.author_id:
        row = (
            db.query(func.avg(ProjectRating.stars), func.count(ProjectRating.id))
            .filter(ProjectRating.ratee_id == post.author_id)
            .first()
        )
        if row and row[1]:
            avg_rating = round(float(row[0]), 2)
            rating_count = int(row[1])

    return {
        "id": post.id,
        "author_id": post.author_id,
        "author_name": author_name,
        "author_department": sp.department if sp else "",
        "author_degree": sp.degree_program if sp else "",
        "author_year": sp.year_of_study if sp else "",
        "author_average_rating": avg_rating,
        "author_rating_count": rating_count,
        "post_type": post.post_type.value,
        "title": post.title,
        "description": post.description or "",
        "category": post.category.name if post.category else "",
        "skills": [s.name for s in post.skills],
        "deadline": post.deadline.isoformat() if post.deadline else None,
        "status": post.status,
        "portfolio_links": post.portfolio_links or [],
        "is_hidden": post.is_hidden,
        "attachments": [
            {
                "id": att.id,
                "original_filename": att.original_filename,
                "content_type": att.content_type,
                "media_kind": att.media_kind or classify_media_kind(Path(att.original_filename).suffix),
                "file_size": att.file_size,
            }
            for att in post.attachments
        ],
        "created_at": post.created_at.isoformat(),
        "updated_at": post.updated_at.isoformat(),
    }


@router.get("")
def list_posts(
    q: str = Query(default="", max_length=120),
    post_type: str = Query(default=""),
    category: str = Query(default=""),
    skills: str = Query(default=""),
    mine_only: bool = Query(default=False),
    account: Account = Depends(require_student),
    db: DBSession = Depends(get_db),
):
    query = (
        db.query(Post)
        .join(Account, Account.id == Post.author_id)
        .filter(
            Account.status == AccountStatusEnum.approved,
            Post.is_hidden == False,  # noqa: E712
        )
    )

    if mine_only:
        query = query.filter(Post.author_id == account.id)

    if post_type in (PostTypeEnum.service_offer.value, PostTypeEnum.project_request.value):
        query = query.filter(Post.post_type == PostTypeEnum(post_type))

    if category.strip():
        query = query.join(Category, Category.id == Post.category_id).filter(
            Category.name.ilike(category.strip())
        )

    skill_filters = [s.strip().lower() for s in skills.split(",") if s.strip()]
    for sk in skill_filters:
        query = query.filter(Post.skills.any(Skill.name.ilike(sk)))

    term = q.strip()
    if term:
        like_term = f"%{term}%"
        query = query.filter(
            or_(
                Post.title.ilike(like_term),
                Post.description.ilike(like_term),
                Post.skills.any(Skill.name.ilike(like_term)),
                Post.category.has(Category.name.ilike(like_term)),
            )
        )

    posts = query.order_by(Post.created_at.desc()).all()

    if not mine_only and account.student_profile:
        scores = score_posts_for_student(account.student_profile, posts)
        posts.sort(key=lambda p: (scores.get(p.id, 0.0), p.created_at.timestamp()), reverse=True)

    return [_serialize_post(p) for p in posts]


@router.get("/{post_id}")
def get_post_detail(
    post_id: int,
    account: Account = Depends(get_approved_account),
    db: DBSession = Depends(get_db),
):
    if account.role not in (RoleEnum.student, RoleEnum.admin):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    post = db.query(Post).filter(Post.id == post_id).first()
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")

    if post.is_hidden and account.role != RoleEnum.admin and post.author_id != account.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")

    if post.author and post.author.status != AccountStatusEnum.approved and account.role != RoleEnum.admin:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")

    return _serialize_post(post, db=db)


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_post(
    post_type: PostTypeEnum = Form(...),
    title: str = Form(..., min_length=2, max_length=200),
    description: str = Form(default=""),
    category: str = Form(..., min_length=1, max_length=80),
    skills: str = Form(...),
    deadline: str | None = Form(default=None),
    portfolio_links: str = Form(default="[]"),
    files: list[UploadFile] = File(default=[]),
    account: Account = Depends(require_student),
    db: DBSession = Depends(get_db),
):
    skill_names = _parse_skills_input(skills)
    if not skill_names:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="At least one skill tag is required.")

    parsed_links = _parse_portfolio_links(portfolio_links)

    parsed_deadline: date | None = None
    if deadline and deadline.strip():
        try:
            parsed_deadline = date.fromisoformat(deadline.strip())
        except ValueError:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid deadline date format (YYYY-MM-DD).")

    cat_obj = get_or_create_category(db, category)
    skill_objs = get_or_create_skills(db, skill_names)

    post = Post(
        author_id=account.id,
        post_type=post_type,
        title=title.strip(),
        description=description.strip() if description else "",
        category_id=cat_obj.id,
        deadline=parsed_deadline,
        status="open",
        portfolio_links=parsed_links,
        skills=skill_objs,
    )
    db.add(post)
    db.flush()

    for upload in files:
        if not upload.filename:
            continue
        rel_path, content_type, size = await save_upload_file(
            upload,
            subdir="post_attachments",
            images_only=False,
            allow_video=True,
        )
        media_kind = classify_media_kind(Path(upload.filename).suffix)
        att = PostAttachment(
            post_id=post.id,
            original_filename=upload.filename,
            storage_path=rel_path,
            content_type=content_type,
            media_kind=media_kind,
            file_size=size,
        )
        db.add(att)

    db.commit()
    db.refresh(post)
    return _serialize_post(post)


@router.put("/{post_id}")
async def update_post(
    post_id: int,
    title: str = Form(..., min_length=2, max_length=200),
    description: str = Form(default=""),
    category: str = Form(..., min_length=1, max_length=80),
    skills: str = Form(...),
    deadline: str | None = Form(default=None),
    post_status: str | None = Form(default=None),
    portfolio_links: str = Form(default="[]"),
    remove_attachment_ids: str = Form(default=""),
    files: list[UploadFile] = File(default=[]),
    account: Account = Depends(require_student),
    db: DBSession = Depends(get_db),
):
    post = db.query(Post).filter(Post.id == post_id).first()
    if not post or post.author_id != account.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")

    skill_names = _parse_skills_input(skills)
    if not skill_names:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="At least one skill tag is required.")

    parsed_links = _parse_portfolio_links(portfolio_links)

    parsed_deadline: date | None = None
    if deadline and deadline.strip():
        try:
            parsed_deadline = date.fromisoformat(deadline.strip())
        except ValueError:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid deadline date format (YYYY-MM-DD).")

    if post_status:
        allowed = VALID_PROJECT_STATUSES if post.post_type == PostTypeEnum.project_request else VALID_SERVICE_STATUSES
        if post_status not in allowed:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Invalid status '{post_status}'.")
        post.status = post_status

    post.title = title.strip()
    post.description = description.strip() if description else ""
    post.category_id = get_or_create_category(db, category).id
    post.skills = get_or_create_skills(db, skill_names)
    post.deadline = parsed_deadline
    post.portfolio_links = parsed_links

    if remove_attachment_ids.strip():
        ids_to_remove = {int(x) for x in remove_attachment_ids.split(",") if x.strip().isdigit()}
        for att in list(post.attachments):
            if att.id in ids_to_remove:
                delete_stored_file(att.storage_path)
                db.delete(att)

    for upload in files:
        if not upload.filename:
            continue
        rel_path, content_type, size = await save_upload_file(
            upload,
            subdir="post_attachments",
            images_only=False,
            allow_video=True,
        )
        media_kind = classify_media_kind(Path(upload.filename).suffix)
        db.add(
            PostAttachment(
                post_id=post.id,
                original_filename=upload.filename,
                storage_path=rel_path,
                content_type=content_type,
                media_kind=media_kind,
                file_size=size,
            )
        )

    db.commit()
    db.refresh(post)
    return _serialize_post(post)


@router.patch("/{post_id}/status")
def update_post_status(
    post_id: int,
    payload: PostStatusUpdate,
    account: Account = Depends(require_student),
    db: DBSession = Depends(get_db),
):
    post = db.query(Post).filter(Post.id == post_id).first()
    if not post or post.author_id != account.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")

    allowed = VALID_PROJECT_STATUSES if post.post_type == PostTypeEnum.project_request else VALID_SERVICE_STATUSES
    if payload.status not in allowed:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Allowed statuses: {', '.join(sorted(allowed))}")

    post.status = payload.status
    db.commit()
    db.refresh(post)
    return _serialize_post(post)


@router.delete("/{post_id}")
def delete_post(
    post_id: int,
    account: Account = Depends(require_student),
    db: DBSession = Depends(get_db),
):
    post = db.query(Post).filter(Post.id == post_id).first()
    if not post or post.author_id != account.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")

    for att in post.attachments:
        delete_stored_file(att.storage_path)
    db.delete(post)
    db.commit()
    return {"message": "Post deleted."}


@router.get("/{post_id}/attachments/{attachment_id}")
def download_post_attachment(
    post_id: int,
    attachment_id: int,
    download: bool = Query(default=False),
    account: Account = Depends(get_approved_account),
    db: DBSession = Depends(get_db),
):
    if account.role not in (RoleEnum.student, RoleEnum.admin):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    att = (
        db.query(PostAttachment)
        .filter(PostAttachment.id == attachment_id, PostAttachment.post_id == post_id)
        .first()
    )
    if not att:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attachment not found.")

    post = att.post
    if post.is_hidden and account.role != RoleEnum.admin and post.author_id != account.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    file_path = resolve_stored_file(att.storage_path)
    disposition = "attachment" if download else "inline"
    return FileResponse(
        path=file_path,
        filename=att.original_filename,
        media_type=att.content_type,
        content_disposition_type=disposition,
    )


@router.get("/{post_id}/rating-candidates")
def get_rating_candidates(
    post_id: int,
    account: Account = Depends(require_student),
    db: DBSession = Depends(get_db),
):
    post = db.query(Post).filter(Post.id == post_id, Post.is_hidden == False).first()  # noqa: E712
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")
    if post.post_type != PostTypeEnum.project_request or post.status != "completed":
        return {"eligible": False, "candidates": []}

    convs = (
        db.query(Conversation)
        .filter(or_(Conversation.user1_id == post.author_id, Conversation.user2_id == post.author_id))
        .all()
    )
    chat_partner_ids = {
        c.user2_id if c.user1_id == post.author_id else c.user1_id
        for c in convs
    }

    if account.id == post.author_id:
        candidate_ids = list(chat_partner_ids)
    elif account.id in chat_partner_ids:
        candidate_ids = [post.author_id]
    else:
        return {"eligible": False, "candidates": []}

    if not candidate_ids:
        return {"eligible": True, "candidates": []}

    students = (
        db.query(Account)
        .join(StudentProfile, StudentProfile.account_id == Account.id)
        .filter(
            Account.id.in_(candidate_ids),
            Account.role == RoleEnum.student,
            Account.status == AccountStatusEnum.approved,
        )
        .all()
    )

    existing_ratings = {
        r.ratee_id: r.stars
        for r in db.query(ProjectRating)
        .filter(ProjectRating.post_id == post_id, ProjectRating.rater_id == account.id)
        .all()
    }

    return {
        "eligible": True,
        "candidates": [
            {
                "account_id": s.id,
                "full_name": s.student_profile.full_name,
                "department": s.student_profile.department,
                "already_rated_stars": existing_ratings.get(s.id),
            }
            for s in students
        ],
    }


@router.post("/{post_id}/ratings", status_code=status.HTTP_201_CREATED)
def submit_project_rating(
    post_id: int,
    payload: ProjectRatingCreate,
    account: Account = Depends(require_student),
    db: DBSession = Depends(get_db),
):
    post = db.query(Post).filter(Post.id == post_id, Post.is_hidden == False).first()  # noqa: E712
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")
    if post.post_type != PostTypeEnum.project_request or post.status != "completed":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Ratings are only allowed on completed project requests.")
    if payload.ratee_id == account.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot rate yourself.")

    ratee = (
        db.query(Account)
        .filter(
            Account.id == payload.ratee_id,
            Account.role == RoleEnum.student,
            Account.status == AccountStatusEnum.approved,
        )
        .first()
    )
    if not ratee:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target student not found.")

    if account.id != post.author_id and payload.ratee_id != post.author_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only rate participants of this project.")

    u1, u2 = min(account.id, payload.ratee_id), max(account.id, payload.ratee_id)
    conv = db.query(Conversation).filter(Conversation.user1_id == u1, Conversation.user2_id == u2).first()
    if not conv:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only students who collaborated via chat on this project can rate each other.")

    existing = (
        db.query(ProjectRating)
        .filter(
            ProjectRating.post_id == post_id,
            ProjectRating.rater_id == account.id,
            ProjectRating.ratee_id == payload.ratee_id,
        )
        .first()
    )
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="You have already rated this participant for this project. Ratings are final.")

    rating = ProjectRating(
        post_id=post_id,
        rater_id=account.id,
        ratee_id=payload.ratee_id,
        stars=payload.stars,
    )
    db.add(rating)
    db.commit()
    return {"message": "Rating submitted.", "stars": payload.stars}
