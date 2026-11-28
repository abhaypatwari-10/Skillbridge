import logging
import smtplib
from email.message import EmailMessage

from app.config import settings

logger = logging.getLogger("skillbridge.email")


def send_email(to_email: str, subject: str, body: str) -> None:
    """
    Send email via SMTP when configured; otherwise log safely to server console.
    Never log or expose SMTP credentials.
    """
    if not settings.SMTP_HOST:
        logger.info(
            "\n========== [DEV EMAIL LOG] ==========\n"
            "To: %s\nSubject: %s\n\n%s\n"
            "=====================================",
            to_email,
            subject,
            body,
        )
        return

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = settings.SMTP_FROM
    msg["To"] = to_email
    msg.set_content(body)

    try:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
            if settings.SMTP_USE_TLS:
                server.starttls()
            if settings.SMTP_USER and settings.SMTP_PASSWORD:
                server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.send_message(msg)
    except Exception as exc:
        logger.error("Failed to send email to %s: %s", to_email, str(exc))
