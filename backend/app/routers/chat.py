from datetime import datetime, timezone
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import and_, or_
from sqlalchemy.orm import Session as DBSession

from app.database import get_db
from app.deps import get_approved_account, require_student, require_student_or_faculty
from app.models import (
    Account,
    AccountStatusEnum,
    ChatReport,
    Conversation,
    Message,
    MessageAttachment,
    Notification,
    RoleEnum,
    UserBlock,
)
from app.services.cleanup import _collect_reported_attachment_paths
from app.utils.storage import delete_stored_file, resolve_stored_file, save_upload_file

router = APIRouter(prefix="/api", tags=["chat"])


class StartConversationRequest(BaseModel):
    target_account_id: int


class EditMessageRequest(BaseModel):
    content: str = Field(min_length=1, max_length=4000)


class CreateReportRequest(BaseModel):
    conversation_id: int
    reported_message_id: int | None = None
    reason_category: str = Field(min_length=2, max_length=80)
    reason_details: str | None = Field(default=None, max_length=1000)


def _account_display_info(acc: Account) -> dict:
    if acc.role == RoleEnum.student and acc.student_profile:
        return {
            "account_id": acc.id,
            "role": acc.role.value,
            "display_name": acc.student_profile.full_name,
            "subtitle": f"{acc.student_profile.department} • {acc.student_profile.year_of_study}",
        }
    if acc.role == RoleEnum.faculty and acc.faculty_profile:
        name = acc.faculty_profile.full_name or acc.email.split("@")[0]
        dept = acc.faculty_profile.department or "Faculty"
        return {
            "account_id": acc.id,
            "role": acc.role.value,
            "display_name": name,
            "subtitle": dept,
        }
    return {
        "account_id": acc.id,
        "role": acc.role.value,
        "display_name": acc.email,
        "subtitle": "",
    }


def _is_blocked(db: DBSession, user_a: int, user_b: int) -> tuple[bool, bool]:
    """Returns (a_blocked_b, b_blocked_a)."""
    blocks = (
        db.query(UserBlock)
        .filter(
            or_(
                and_(UserBlock.blocker_id == user_a, UserBlock.blocked_id == user_b),
                and_(UserBlock.blocker_id == user_b, UserBlock.blocked_id == user_a),
            )
        )
        .all()
    )
    a_blocked_b = any(b.blocker_id == user_a for b in blocks)
    b_blocked_a = any(b.blocker_id == user_b for b in blocks)
    return a_blocked_b, b_blocked_a


def _serialize_message(msg: Message) -> dict:
    return {
        "id": msg.id,
        "conversation_id": msg.conversation_id,
        "sender_id": msg.sender_id,
        "content": msg.content,
        "is_edited": msg.is_edited,
        "edited_at": msg.edited_at.isoformat() if msg.edited_at else None,
        "created_at": msg.created_at.isoformat(),
        "attachments": [
            {
                "id": att.id,
                "original_filename": att.original_filename,
                "content_type": att.content_type,
                "file_size": att.file_size,
            }
            for att in msg.attachments
        ],
    }


@router.get("/chat/conversations")
def list_conversations(
    account: Account = Depends(require_student_or_faculty),
    db: DBSession = Depends(get_db),
):
    convs = (
        db.query(Conversation)
        .filter(or_(Conversation.user1_id == account.id, Conversation.user2_id == account.id))
        .order_by(Conversation.updated_at.desc())
        .all()
    )
    results = []
    for c in convs:
        partner_id = c.user2_id if c.user1_id == account.id else c.user1_id
        partner = db.query(Account).filter(Account.id == partner_id).first()
        if not partner:
            continue
        last_msg = c.messages[-1] if c.messages else None
        blocked_by_me, blocked_by_partner = _is_blocked(db, account.id, partner_id)
        results.append(
            {
                "id": c.id,
                "partner": _account_display_info(partner),
                "last_message": _serialize_message(last_msg) if last_msg else None,
                "blocked_by_me": blocked_by_me,
                "blocked_by_partner": blocked_by_partner,
                "updated_at": c.updated_at.isoformat(),
            }
        )
    return results


@router.post("/chat/conversations/start")
def start_or_get_conversation(
    payload: StartConversationRequest,
    account: Account = Depends(require_student_or_faculty),
    db: DBSession = Depends(get_db),
):
    if payload.target_account_id == account.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot start a conversation with yourself.")

    target = (
        db.query(Account)
        .filter(
            Account.id == payload.target_account_id,
            Account.status == AccountStatusEnum.approved,
            Account.role.in_([RoleEnum.student, RoleEnum.faculty]),
        )
        .first()
    )
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    u1, u2 = min(account.id, target.id), max(account.id, target.id)
    conv = db.query(Conversation).filter(Conversation.user1_id == u1, Conversation.user2_id == u2).first()

    blocked_by_me, blocked_by_partner = _is_blocked(db, account.id, target.id)
    if not conv:
        if blocked_by_me or blocked_by_partner:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cannot start a new conversation because a block is active between these accounts.",
            )
        conv = Conversation(user1_id=u1, user2_id=u2)
        db.add(conv)
        db.commit()
        db.refresh(conv)

    return {
        "id": conv.id,
        "partner": _account_display_info(target),
        "blocked_by_me": blocked_by_me,
        "blocked_by_partner": blocked_by_partner,
    }


@router.get("/chat/conversations/{conv_id}/messages")
def get_conversation_messages(
    conv_id: int,
    account: Account = Depends(require_student_or_faculty),
    db: DBSession = Depends(get_db),
):
    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    if not conv or account.id not in (conv.user1_id, conv.user2_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")

    partner_id = conv.user2_id if conv.user1_id == account.id else conv.user1_id
    partner = db.query(Account).filter(Account.id == partner_id).first()
    blocked_by_me, blocked_by_partner = _is_blocked(db, account.id, partner_id)

    return {
        "conversation_id": conv.id,
        "partner": _account_display_info(partner),
        "blocked_by_me": blocked_by_me,
        "blocked_by_partner": blocked_by_partner,
        "messages": [_serialize_message(m) for m in conv.messages],
    }


@router.post("/chat/conversations/{conv_id}/messages", status_code=status.HTTP_201_CREATED)
async def send_message(
    conv_id: int,
    content: str = Form(default=""),
    files: list[UploadFile] = File(default=[]),
    account: Account = Depends(require_student_or_faculty),
    db: DBSession = Depends(get_db),
):
    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    if not conv or account.id not in (conv.user1_id, conv.user2_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")

    partner_id = conv.user2_id if conv.user1_id == account.id else conv.user1_id
    blocked_by_me, blocked_by_partner = _is_blocked(db, account.id, partner_id)
    if blocked_by_me or blocked_by_partner:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Messages cannot be sent while a block is active in this conversation.",
        )

    valid_files = [f for f in files if f.filename]
    clean_content = content.strip()
    if not clean_content and not valid_files:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Message text or attachment is required.")

    msg = Message(
        conversation_id=conv.id,
        sender_id=account.id,
        content=clean_content,
    )
    db.add(msg)
    db.flush()

    for upload in valid_files:
        rel_path, content_type, size = await save_upload_file(upload, subdir="chat_attachments", images_only=False)
        db.add(
            MessageAttachment(
                message_id=msg.id,
                original_filename=upload.filename,
                storage_path=rel_path,
                content_type=content_type,
                file_size=size,
            )
        )

    conv.updated_at = datetime.now(timezone.utc)

    sender_info = _account_display_info(account)
    preview = clean_content[:100] if clean_content else f"Sent {len(valid_files)} attachment(s)"
    db.add(
        Notification(
            account_id=partner_id,
            type="new_message",
            title=f"New message from {sender_info['display_name']}",
            body=preview,
            link=f"/chat?conversation={conv.id}",
        )
    )

    db.commit()
    db.refresh(msg)
    return _serialize_message(msg)


@router.put("/chat/messages/{msg_id}")
def edit_message(
    msg_id: int,
    payload: EditMessageRequest,
    account: Account = Depends(require_student_or_faculty),
    db: DBSession = Depends(get_db),
):
    msg = db.query(Message).filter(Message.id == msg_id).first()
    if not msg or msg.sender_id != account.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Message not found.")

    msg.content = payload.content.strip()
    msg.is_edited = True
    msg.edited_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(msg)
    return _serialize_message(msg)


@router.delete("/chat/messages/{msg_id}")
def delete_message(
    msg_id: int,
    account: Account = Depends(require_student_or_faculty),
    db: DBSession = Depends(get_db),
):
    msg = db.query(Message).filter(Message.id == msg_id).first()
    if not msg or msg.sender_id != account.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Message not found.")

    protected_paths = _collect_reported_attachment_paths(db)
    for att in msg.attachments:
        if att.storage_path not in protected_paths:
            delete_stored_file(att.storage_path)

    db.delete(msg)
    db.commit()
    return {"message": "Message deleted."}


@router.get("/chat/attachments/{attachment_id}")
def download_chat_attachment(
    attachment_id: int,
    account: Account = Depends(get_approved_account),
    db: DBSession = Depends(get_db),
):
    att = db.query(MessageAttachment).filter(MessageAttachment.id == attachment_id).first()
    if att:
        conv = att.message.conversation
        if account.id in (conv.user1_id, conv.user2_id):
            file_path = resolve_stored_file(att.storage_path)
            return FileResponse(path=file_path, filename=att.original_filename, media_type=att.content_type)

    # Admin can access attachments ONLY if referenced in a ChatReport snapshot
    if account.role == RoleEnum.admin:
        reports = db.query(ChatReport).all()
        for rep in reports:
            for snap_msg in rep.snapshot_messages or []:
                for snap_att in snap_msg.get("attachments", []) or []:
                    if snap_att.get("id") == attachment_id:
                        file_path = resolve_stored_file(snap_att["storage_path"])
                        return FileResponse(
                            path=file_path,
                            filename=snap_att["original_filename"],
                            media_type=snap_att["content_type"],
                        )

    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")


@router.post("/chat/block/{target_account_id}")
def block_user(
    target_account_id: int,
    account: Account = Depends(require_student_or_faculty),
    db: DBSession = Depends(get_db),
):
    if target_account_id == account.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot block yourself.")
    existing = (
        db.query(UserBlock)
        .filter(UserBlock.blocker_id == account.id, UserBlock.blocked_id == target_account_id)
        .first()
    )
    if not existing:
        db.add(UserBlock(blocker_id=account.id, blocked_id=target_account_id))
        db.commit()
    return {"blocked": True}


@router.delete("/chat/block/{target_account_id}")
def unblock_user(
    target_account_id: int,
    account: Account = Depends(require_student_or_faculty),
    db: DBSession = Depends(get_db),
):
    db.query(UserBlock).filter(
        UserBlock.blocker_id == account.id,
        UserBlock.blocked_id == target_account_id,
    ).delete(synchronize_session=False)
    db.commit()
    return {"blocked": False}


@router.post("/chat/reports", status_code=status.HTTP_201_CREATED)
def submit_chat_report(
    payload: CreateReportRequest,
    account: Account = Depends(require_student),
    db: DBSession = Depends(get_db),
):
    conv = db.query(Conversation).filter(Conversation.id == payload.conversation_id).first()
    if not conv or account.id not in (conv.user1_id, conv.user2_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")

    partner_id = conv.user2_id if conv.user1_id == account.id else conv.user1_id

    if payload.reported_message_id is not None:
        target_msg = (
            db.query(Message)
            .filter(Message.id == payload.reported_message_id, Message.conversation_id == conv.id)
            .first()
        )
        if not target_msg:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reported message not found.")

    # Capture immutable snapshot of messages + attachments for admin review
    # (retains original reported version even if later edited/deleted)
    snapshot = []
    for m in conv.messages:
        snapshot.append(
            {
                "id": m.id,
                "sender_id": m.sender_id,
                "content": m.content,
                "is_edited": m.is_edited,
                "created_at": m.created_at.isoformat(),
                "is_reported_target": (m.id == payload.reported_message_id) if payload.reported_message_id else True,
                "attachments": [
                    {
                        "id": att.id,
                        "original_filename": att.original_filename,
                        "storage_path": att.storage_path,
                        "content_type": att.content_type,
                        "file_size": att.file_size,
                    }
                    for att in m.attachments
                ],
            }
        )

    report = ChatReport(
        reporter_id=account.id,
        reported_user_id=partner_id,
        conversation_id=conv.id,
        reported_message_id=payload.reported_message_id,
        reason_category=payload.reason_category.strip(),
        reason_details=payload.reason_details.strip() if payload.reason_details else None,
        snapshot_messages=snapshot,
    )
    db.add(report)
    db.commit()

    return {"message": "Report submitted for admin review.", "report_id": report.id}


@router.get("/notifications")
def list_notifications(
    account: Account = Depends(get_approved_account),
    db: DBSession = Depends(get_db),
):
    items = (
        db.query(Notification)
        .filter(Notification.account_id == account.id)
        .order_by(Notification.created_at.desc())
        .limit(40)
        .all()
    )
    return [
        {
            "id": n.id,
            "type": n.type,
            "title": n.title,
            "body": n.body,
            "link": n.link,
            "is_read": n.is_read,
            "created_at": n.created_at.isoformat(),
        }
        for n in items
    ]


@router.post("/notifications/read-all")
def mark_all_notifications_read(
    account: Account = Depends(get_approved_account),
    db: DBSession = Depends(get_db),
):
    db.query(Notification).filter(
        Notification.account_id == account.id,
        Notification.is_read == False,  # noqa: E712
    ).update({"is_read": True}, synchronize_session=False)
    db.commit()
    return {"ok": True}
