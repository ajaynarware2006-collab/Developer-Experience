import os
import smtplib
from email.message import EmailMessage

from dotenv import load_dotenv

load_dotenv()

SMTP_HOST = os.getenv("SMTP_HOST", "smtp.gmail.com")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))


def smtp_configured() -> bool:
    return bool(os.getenv("SMTP_EMAIL") and os.getenv("SMTP_PASSWORD"))


def send_email(recipient: str, subject: str, body: str) -> None:
    sender, password = os.getenv("SMTP_EMAIL"), os.getenv("SMTP_PASSWORD")
    if not sender:
        raise RuntimeError("SMTP_EMAIL is not configured.")
    if not password:
        raise RuntimeError("SMTP_PASSWORD is not configured.")
    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = sender
    message["To"] = recipient
    message.set_content(body)
    with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=20) as server:
        server.starttls()
        server.login(sender, password)
        server.send_message(message)


def send_verification_code(recipient_email: str, verification_code: str) -> None:
    send_email(
        recipient_email,
        "DEV/XP Email Verification Code",
        f"Hello,\n\nWelcome to DEV/XP.\nYour email verification code is: {verification_code}\n\n"
        "This code expires in 10 minutes. If you did not create a DEV/XP account, ignore this email.\n\n— DEV/XP",
    )
