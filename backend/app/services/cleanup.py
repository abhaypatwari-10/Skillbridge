from sqlalchemy import or_
from sqlalchemy.orm import Session as DBSession

from app.models import (
    Account,
    ChatReport,
    Conversation,
    Message,
    MessageAttachment,
    Post,
    PostAttachment,
    ProjectRating,
    Session,
)
from app.utils.storage import delete_stored_file


def _collect_reported_attachment_paths(db: DBSession) -> set[str]:
    """
    Collect storage paths referenced in existing ChatReport snapshots so that
    evidence attachments remain accessible to the admin even if messages/conversations
    are deleted or an account is suspended.
    """
    paths: set[str] = set()
    reports = db.query(ChatReport.snapshot_messages).all()
    for (snapshot,) in reports:
        if not isinstance(snapshot, list):
            continue
        for msg in snapshot:
            for att in msg.get("attachments", []) or []:
                if att.get("storage_path"):
                    paths.add(att["storage_path"])
    return paths


def purge_user_posts_and_chats(db: DBSession, account_id: int) -> None:
    """
    Permanently delete all posts (and their attachments) authored by `account_id`,
    and all chat conversations (for both participants) involving `account_id`.
    Used by both admin suspension and self-service account deletion.
    """
    protected_paths = _collect_reported_attachment_paths(db)

    # 1. Delete posts and post attachments
    posts = db.query(Post).filter(Post.author_id == account_id).all()
    for post in posts:
        for att in post.attachments:
            delete_stored_file(att.storage_path)
        db.delete(post)

    # 2. Delete conversations involving this account (for both participants)
    conversations = (
        db.query(Conversation)
        .filter(or_(Conversation.user1_id == account_id, Conversation.user2_id == account_id))
        .all()
    )
    for conv in conversations:
        for msg in conv.messages:
            for att in msg.attachments:
                if att.storage_path not in protected_paths:
                    delete_stored_file(att.storage_path)
        db.delete(conv)


def permanently_delete_student_account(db: DBSession, account: Account) -> None:
    """
    Permanently delete a student's own account, profile, posts, chats for both participants,
    and ratings, allowing future re-registration with the same student ID and email.
    """
    purge_user_posts_and_chats(db, account.id)

    # Delete ratings given or received
    db.query(ProjectRating).filter(
        or_(ProjectRating.rater_id == account.id, ProjectRating.ratee_id == account.id)
    ).delete(synchronize_session=False)

    # Delete ID card image if still present
    if account.student_profile and account.student_profile.id_card_storage_path:
        delete_stored_file(account.student_profile.id_card_storage_path)

    # Delete active sessions
    db.query(Session).filter(Session.account_id == account.id).delete(synchronize_session=False)

    db.delete(account)
    db.commit()
