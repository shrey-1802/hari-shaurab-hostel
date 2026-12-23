"""
SMTP Email Notification Service for Automated Birthday Reminders.
- Reads SMTP credentials strictly from backend environment variables.
- Sends both HTML and plain-text emails.
- Never logs passwords or secrets.
- Failures for one recipient never block other recipients.
"""
import asyncio
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
import smtplib
from urllib.parse import quote
from loguru import logger

from app.core.config import settings


def clean_whatsapp_number(phone: str | None) -> str:
    """Normalize an Indian or international mobile number to digits-only with country code."""
    if not phone:
        return ""
    digits = "".join(ch for ch in str(phone) if ch.isdigit())
    if len(digits) == 10:
        return f"91{digits}"
    if len(digits) >= 11:
        return digits
    return ""


def build_birthday_whatsapp_url(phone: str | None, student_name: str) -> str:
    """Build official WhatsApp Click-to-Chat URL with personalised Jai Swaminarayan greeting."""
    clean_num = clean_whatsapp_number(phone)
    if not clean_num:
        return ""
    message = (
        "Jai Swaminarayan!\n\n"
        f"Das na Das {student_name},\n\n"
        "Wishing you many many happy returns of the day!\n\n"
        "May Swamiji bless you with good health, happiness, prosperity and success in every step of your life.\n\n"
        "Have a wonderful birthday! 🎂🙏"
    )
    return f"https://wa.me/{clean_num}?text={quote(message)}"


def _send_smtp_sync(to_email: str, subject: str, plain_body: str, html_body: str) -> None:
    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    from_email = settings.SMTP_FROM_EMAIL or settings.SMTP_USERNAME or "noreply@harisaurabhhostel.com"
    msg["From"] = f"{settings.SMTP_FROM_NAME} <{from_email}>"
    msg["To"] = to_email

    msg.attach(MIMEText(plain_body, "plain", "utf-8"))
    msg.attach(MIMEText(html_body, "html", "utf-8"))

    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as server:
        if settings.SMTP_USE_TLS:
            server.starttls()
        if settings.SMTP_USERNAME and settings.SMTP_PASSWORD:
            server.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
        server.sendmail(from_email, [to_email], msg.as_string())


async def send_birthday_reminder_email(
    to_email: str,
    student_name: str,
    room_number: str,
    floor_number: int | str,
    student_mobile: str,
) -> bool:
    """Send tomorrow's birthday reminder email to a single leader. Returns True on success."""
    if not settings.EMAIL_NOTIFICATIONS_ENABLED or not settings.SMTP_HOST:
        logger.info(f"Email skipped for {to_email} (EMAIL_NOTIFICATIONS_ENABLED=False or SMTP_HOST unset)")
        return False

    wa_url = build_birthday_whatsapp_url(student_mobile, student_name)
    subject = f"🎂 Birthday Reminder: Tomorrow is {student_name}'s Birthday!"

    plain_body = (
        "Jai Swaminarayan!\n\n"
        "Dear Hostel Team,\n\n"
        "This is a friendly reminder that tomorrow is the birthday of one of our hostel students.\n\n"
        "Student Information\n"
        f"- Student Name: {student_name}\n"
        f"- Room Number: {room_number}\n"
        f"- Floor: {floor_number}\n"
        f"- Mobile Number: {student_mobile or 'N/A'}\n\n"
        "Please remember to wish the student on their special day.\n\n"
        + (f"Wish {student_name} on WhatsApp: {wa_url}\n\n" if wa_url else "")
        + "May Swamiji bless everyone with happiness, good health and success.\n\n"
        "Regards,\n"
        "Hari-Saurabh Hostel Management"
    )

    wa_button_html = (
        f'<p style="margin:20px 0;">'
        f'<a href="{wa_url}" style="display:inline-block;background:#25D366;color:#ffffff;'
        f'text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:bold;">'
        f'Wish {student_name} on WhatsApp</a></p>'
        if wa_url
        else ""
    )

    html_body = f"""
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#ffffff;border:1px solid #f0e4c8;border-radius:16px;">
      <p style="font-size:15px;color:#4A4A4A;">Jai Swaminarayan!</p>
      <p style="font-size:14px;color:#4A4A4A;">Dear Hostel Team,</p>
      <p style="font-size:14px;color:#4A4A4A;">This is a friendly reminder that tomorrow is the birthday of one of our hostel students.</p>
      <div style="background:#FFFBF2;border:1px solid #F2C46D;border-radius:12px;padding:16px;margin:16px 0;">
        <p style="margin:0 0 8px 0;font-weight:bold;color:#B87314;">Student Information</p>
        <ul style="margin:0;padding-left:18px;color:#4A4A4A;font-size:14px;line-height:1.7;">
          <li><strong>Student Name:</strong> {student_name}</li>
          <li><strong>Room Number:</strong> {room_number}</li>
          <li><strong>Floor:</strong> {floor_number}</li>
          <li><strong>Mobile Number:</strong> {student_mobile or 'N/A'}</li>
        </ul>
      </div>
      <p style="font-size:14px;color:#4A4A4A;">Please remember to wish the student on their special day.</p>
      <p style="font-size:14px;color:#4A4A4A;">You can directly open WhatsApp using the link below to send a personalised birthday greeting.</p>
      {wa_button_html}
      <p style="font-size:14px;color:#4A4A4A;">May Swamiji bless everyone with happiness, good health and success.</p>
      <p style="font-size:14px;color:#4A4A4A;margin-top:20px;">Regards,<br/><strong>Hari-Saurabh Hostel Management</strong></p>
    </div>
    """

    try:
        await asyncio.to_thread(_send_smtp_sync, to_email, subject, plain_body, html_body)
        logger.info(f"Birthday reminder email sent to {to_email} for student '{student_name}'")
        return True
    except Exception as exc:
        logger.error(f"Failed to send birthday reminder email to {to_email}: {type(exc).__name__}")
        return False
