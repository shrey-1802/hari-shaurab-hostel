import asyncio
from datetime import datetime
from zoneinfo import ZoneInfo
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from apscheduler.triggers.interval import IntervalTrigger
from loguru import logger
from sqlalchemy import text
from app.core.config import settings
from app.db.session import AsyncSessionLocal
from app.repositories.student_repository import StudentRepository
from app.repositories.birthday_log_repository import BirthdayLogRepository
from app.services.notification_service import NotificationService
from app.services.push_notification_service import PushNotificationService
from app.services.email_service import send_birthday_reminder_email
from app.models.birthday_log import BirthdayLog

scheduler = AsyncIOScheduler(timezone=settings.BIRTHDAY_TIMEZONE)


async def check_birthdays():
    """
    Scheduled task: checks for today's and tomorrow's birthdays,
    creates in-app notifications and sends push notifications.
    Runs every hour. Birthday logs prevent duplicate notifications.
    """
    logger.info("🎂 Birthday scheduler running...")

    async with AsyncSessionLocal() as db:
        try:
            student_repo = StudentRepository(db)
            birthday_log_repo = BirthdayLogRepository(db)
            notification_service = NotificationService(db)
            push_service = PushNotificationService(db)

            today = datetime.now(ZoneInfo(settings.BIRTHDAY_TIMEZONE)).date()

            # --- Check Today's Birthdays ---
            today_students = await student_repo.get_birthdays_today(today)
            for student in today_students:
                already_sent = await birthday_log_repo.exists(
                    student_id=student.id,
                    notification_date=today,
                    notification_type="today",
                )
                if already_sent:
                    continue

                logger.info(f"🎂 Birthday TODAY: {student.full_name}")

                # Create in-app notifications
                notifications = await notification_service.notify_birthday_today(student)

                # Send push notifications
                recipient_ids = [n.recipient_id for n in notifications]
                if recipient_ids:
                    await push_service.send_to_users(
                        user_ids=recipient_ids,
                        title="🎂 Birthday Today!",
                        body=f"Today is {student.full_name}'s birthday! Room {student.room_number}",
                        data={
                            "type": "birthday_today",
                            "student_id": str(student.id),
                        },
                    )

                # Log to prevent duplicates
                log = BirthdayLog(
                    student_id=student.id,
                    notification_date=today,
                    birthday_date=student.date_of_birth,
                    notification_type="today",
                )
                await birthday_log_repo.create(log)

            # --- Check Tomorrow's Birthdays ---
            tomorrow_students = await student_repo.get_birthdays_tomorrow(today)
            for student in tomorrow_students:
                already_sent = await birthday_log_repo.exists(
                    student_id=student.id,
                    notification_date=today,
                    notification_type="tomorrow",
                )
                if already_sent:
                    continue

                logger.info(f"🎂 Birthday TOMORROW: {student.full_name}")

                # Create in-app notifications
                notifications = await notification_service.notify_birthday_tomorrow(student)

                # Send push notifications
                recipient_ids = [n.recipient_id for n in notifications]
                if recipient_ids:
                    await push_service.send_to_users(
                        user_ids=recipient_ids,
                        title="🎂 Birthday Reminder",
                        body=f"{student.full_name}'s birthday is tomorrow. Room {student.room_number}",
                        data={
                            "type": "birthday_tomorrow",
                            "student_id": str(student.id),
                        },
                    )

                # Send individual email notifications to all active hostel leaders
                try:
                    prof_res = await db.execute(
                        text("SELECT email FROM public.profiles WHERE is_active = true AND email IS NOT NULL")
                    )
                    leader_emails = [r[0] for r in prof_res.fetchall() if r[0]]
                    if len(leader_emails) < 6:
                        logger.warning(f"Expected 6 active leaders, found {len(leader_emails)} active emails")
                    for leader_email in leader_emails:
                        await send_birthday_reminder_email(
                            to_email=leader_email,
                            student_name=student.full_name,
                            room_number=str(student.room_number or ""),
                            floor_number=student.floor_number or "",
                            student_mobile=getattr(student, "student_mobile", "") or "",
                        )
                except Exception as email_err:
                    logger.error(f"Birthday email dispatch error for {student.full_name}: {type(email_err).__name__}")

                # Log to prevent duplicates
                log = BirthdayLog(
                    student_id=student.id,
                    notification_date=today,
                    birthday_date=student.date_of_birth,
                    notification_type="tomorrow",
                )
                await birthday_log_repo.create(log)

            await db.commit()
            logger.info("🎂 Birthday scheduler completed successfully")

        except Exception as e:
            await db.rollback()
            logger.error(f"🎂 Birthday scheduler error: {e}")


def start_scheduler():
    """Start the APScheduler with daily 8:00 PM IST cron + hourly fallback check."""
    scheduler.add_job(
        check_birthdays,
        trigger=CronTrigger(
            hour=settings.BIRTHDAY_REMINDER_HOUR,
            minute=settings.BIRTHDAY_REMINDER_MINUTE,
            timezone=settings.BIRTHDAY_TIMEZONE,
        ),
        id="birthday_check_daily_ist",
        name="Daily 8:00 PM IST birthday reminder",
        replace_existing=True,
    )
    scheduler.add_job(
        check_birthdays,
        trigger=IntervalTrigger(hours=settings.BIRTHDAY_CHECK_INTERVAL_HOURS),
        id="birthday_check",
        name="Check birthdays every hour",
        replace_existing=True,
    )
    scheduler.start()
    logger.info(
        f"🕐 Scheduler started — daily at {settings.BIRTHDAY_REMINDER_HOUR:02d}:{settings.BIRTHDAY_REMINDER_MINUTE:02d} "
        f"{settings.BIRTHDAY_TIMEZONE} + every {settings.BIRTHDAY_CHECK_INTERVAL_HOURS}h"
    )


def stop_scheduler():
    """Gracefully stop the scheduler."""
    if scheduler.running:
        scheduler.shutdown(wait=False)
        logger.info("🕐 Scheduler stopped")
