from uuid import UUID
from typing import Optional, List, Dict
from datetime import datetime, timezone
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.student import Student
from app.models.registration_link import RegistrationLink
from app.models.user import User
from app.core.enums import UserRole, AuditAction, NotificationType, RegistrationStatus
from app.core.room_config import (
    ALL_FLOOR_ROOM_RANGES,
    get_room_capacity,
    get_rooms_for_scope,
    is_room_in_wing_scope,
)
from app.core.exceptions import NotFoundError, ConflictError, BadRequestError, FloorAccessError, RoomAccessError
from app.repositories.registration_repository import RegistrationRepository
from app.repositories.student_repository import StudentRepository
from app.services.audit_service import AuditService
from app.services.notification_service import NotificationService


def _is_main_leader_token(token: str) -> bool:
    return (token or "").strip().lower() in {"all", "main", "main-leader"}


def _is_room_in_range(
    room_num: str,
    room_start: Optional[str],
    room_end: Optional[str],
    floor_number: Optional[int] = None,
) -> bool:
    return is_room_in_wing_scope(room_num, room_start, room_end, floor_number)


class RegistrationService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.repo = RegistrationRepository(db)
        self.student_repo = StudentRepository(db)
        self.audit_service = AuditService(db)
        self.notification_service = NotificationService(db)

    async def get_link_info(self, token: str) -> Dict:
        """
        Validate registration token and return role-based floor/room scope
        and allowed rooms with live capacity & availability info (6 for 4000/6000, 2 otherwise).
        - 'all' / 'main' / 'main-leader': Main Leader link (Floor 4: 401-418 & 4000; Floor 6: 601-618 & 6000)
        - 'wl-a' .. 'wl-d': Wing Leader link (locked to assigned floor & room range)
        """
        if _is_main_leader_token(token):
            available_rooms = []
            for floor_num in sorted(ALL_FLOOR_ROOM_RANGES.keys()):
                for room_str in get_rooms_for_scope(floor_num):
                    capacity = get_room_capacity(room_str)
                    occupied = await self.repo.count_room_occupancy(floor_num, room_str)
                    available_rooms.append({
                        "floor_number": floor_num,
                        "room_number": room_str,
                        "occupied": occupied,
                        "capacity": capacity,
                        "available_beds": max(0, capacity - occupied),
                        "is_available": occupied < capacity,
                    })

            return {
                "registration_token": "all",
                "scope_type": "ALL",
                "is_all_access": True,
                "assigned_floor": None,
                "allowed_floors": [4, 6],
                "room_start": None,
                "room_end": None,
                "wing_leader_name": "Main Leader (All Floors: PriyankBhai & ShyamBhai)",
                "is_active": True,
                "available_rooms": available_rooms,
            }

        link = await self.repo.get_by_token(token)
        if not link:
            raise NotFoundError(f"Registration link with token '{token}' not found or inactive.")

        rooms_list = get_rooms_for_scope(link.assigned_floor, link.room_start, link.room_end)

        # Calculate occupancy & availability for each room (6 for 4000/6000, 2 otherwise)
        available_rooms = []
        for room_num in rooms_list:
            capacity = get_room_capacity(room_num)
            occupied = await self.repo.count_room_occupancy(link.assigned_floor, room_num)
            available_beds = max(0, capacity - occupied)
            is_available = occupied < capacity
            available_rooms.append({
                "floor_number": link.assigned_floor,
                "room_number": room_num,
                "occupied": occupied,
                "capacity": capacity,
                "available_beds": available_beds,
                "is_available": is_available,
            })

        return {
            "registration_token": link.registration_token,
            "scope_type": "WING",
            "is_all_access": False,
            "assigned_floor": link.assigned_floor,
            "allowed_floors": [link.assigned_floor],
            "room_start": link.room_start,
            "room_end": link.room_end,
            "wing_leader_name": link.wing_leader_name,
            "is_active": link.is_active,
            "available_rooms": available_rooms,
        }

    async def create_self_registration(
        self,
        token: str,
        data: Dict,
        ip_address: Optional[str] = None,
    ) -> Student:
        """
        Create student self-registration record via shareable role-based link.
        - Main Leader link ('all'): allows Floor 4 or Floor 6 and any room (incl. 4000 & 6000).
        - Wing Leader link: auto-assigns floor and restricts rooms strictly to assigned wing.
        Enforces room capacity (6 for 4000/6000, 2 otherwise), auto-approves immediately, notifies leader, and records audit log.
        """
        room_num = str(data["room_number"]).strip()

        if _is_main_leader_token(token):
            raw_floor = data.get("floor_number")
            if raw_floor is None:
                raise BadRequestError("Please select a floor (Floor 4 or Floor 6).")
            assigned_floor = int(raw_floor)
            if assigned_floor not in ALL_FLOOR_ROOM_RANGES:
                raise BadRequestError("Invalid floor number. Allowed floors are 4 and 6.")

            allowed_rooms = get_rooms_for_scope(assigned_floor)
            if room_num not in allowed_rooms:
                raise BadRequestError(
                    f"Room {room_num} is not valid for Floor {assigned_floor}."
                )

            link = None
            target_token = "all"
            owner_leader_id = None
        else:
            link = await self.repo.get_by_token(token)
            if not link:
                raise NotFoundError(f"Registration link '{token}' is invalid or expired.")

            assigned_floor = link.assigned_floor
            target_token = token
            owner_leader_id = link.wing_leader_id

            # Enforce Room Restriction (includes 4000 for 410-418, 6000 for 610-618)
            if not _is_room_in_range(room_num, link.room_start, link.room_end, assigned_floor):
                raise BadRequestError(
                    f"Room {room_num} is outside the allowed range for this registration link."
                )

        # Enforce Room Capacity Rule (6 for 4000/6000, 2 for standard rooms)
        room_capacity = get_room_capacity(room_num)
        current_occupants = await self.repo.count_room_occupancy(assigned_floor, room_num)
        if current_occupants >= room_capacity:
            raise ConflictError(
                f"Room {room_num} on Floor {assigned_floor} is already full (maximum {room_capacity} students allowed in this room)."
            )

        # Check duplicate student number
        existing = await self.student_repo.get_by_student_number(data["student_number"])
        if existing:
            raise ConflictError(f"Student number '{data['student_number']}' already registered in the system.")

        # Auto-approve immediately (no manual approval workflow)
        student = Student(
            full_name=data["full_name"],
            first_name=data.get("first_name"),
            middle_name=data.get("middle_name"),
            last_name=data.get("last_name"),
            date_of_birth=data["date_of_birth"],
            student_number=data["student_number"],
            student_mobile=data["student_mobile"],
            is_son_of_ambrish=data.get("is_son_of_ambrish", False),
            does_puja=data.get("does_puja"),
            liked_food=data.get("liked_food"),
            disliked_food=data.get("disliked_food"),
            parent_name=data.get("parent_name"),
            parent_mobile=data.get("parent_mobile"),
            college_name=data.get("college_name"),
            department=data.get("department"),
            study_year=data.get("study_year"),
            semester_cgpas=data.get("semester_cgpas"),
            semester_result=data.get("semester_result"),
            hobby=data.get("hobby"),
            hostel_friends=data.get("hostel_friends"),
            non_hostel_friends=data.get("non_hostel_friends"),
            floor_number=assigned_floor,
            room_number=room_num,
            profile_picture_url=data.get("profile_picture_url"),
            registration_status=RegistrationStatus.APPROVED.value,
            approved_at=datetime.now(timezone.utc),
            registered_via_link=target_token,
            registration_source="SELF_REGISTRATION",
            created_by=owner_leader_id,
        )

        student = await self.student_repo.create(student)

        # Audit log
        await self.audit_service.log(
            user_id=owner_leader_id,
            action=AuditAction.CREATE_STUDENT_REGISTRATION,
            description=f"Student self-registered: {student.full_name} for Room {student.room_number} (Floor {student.floor_number}) via link '{target_token}'",
            ip_address=ip_address,
        )

        # Notify Wing Leader if submitted via a wing link
        if owner_leader_id:
            await self.notification_service.create_notification(
                recipient_id=owner_leader_id,
                notification_type=NotificationType.NEW_STUDENT,
                title="New Student Registered",
                message=f"Name: {student.full_name} | Room: {student.room_number} (Floor {student.floor_number}) | Status: Registered",
                data=f'{{"student_id": "{student.id}", "student_name": "{student.full_name}", "room_number": "{student.room_number}"}}',
            )

        return student

    async def get_pending_registrations(
        self,
        user_role: str,
        user_floor: Optional[int] = None,
        room_start: Optional[str] = None,
        room_end: Optional[str] = None,
    ) -> List[Student]:
        """
        Get pending registrations. Main leaders see all; Wing leaders see only their link/assigned rooms. (Rule 8 & 9)
        """
        if user_role in [UserRole.MAIN_LEADER.value, UserRole.MAIN_LEADER]:
            return await self.repo.get_pending_registrations()
        
        return await self.repo.get_pending_registrations(
            floor_restriction=user_floor,
            room_start=room_start,
            room_end=room_end,
        )

    async def approve_registration(
        self,
        student_id: UUID,
        approver_id: UUID,
        user_role: str,
        user_floor: Optional[int] = None,
        room_start: Optional[str] = None,
        room_end: Optional[str] = None,
        ip_address: Optional[str] = None,
    ) -> Student:
        """
        Approve a pending student self-registration. (Rule 6)
        """
        student = await self.student_repo.get_by_id(student_id)
        if not student:
            raise NotFoundError("Student registration")

        if student.registration_status == RegistrationStatus.APPROVED.value:
            return student

        # Verify access permission for Wing Leader (floor + room range)
        if user_role not in [UserRole.MAIN_LEADER.value, UserRole.MAIN_LEADER]:
            if user_floor is not None and student.floor_number != user_floor:
                raise FloorAccessError(f"Access denied: You only manage Floor {user_floor}")
            if room_start and room_end and not _is_room_in_range(student.room_number, room_start, room_end, user_floor):
                raise RoomAccessError(
                    f"Access denied: You only manage rooms {room_start}–{room_end} on Floor {user_floor}"
                )

        # Check room capacity rule again before approval
        room_capacity = get_room_capacity(student.room_number)
        occupants = await self.repo.count_room_occupancy(student.floor_number, student.room_number)
        # Exclude this student if already counted
        if student.registration_status != RegistrationStatus.PENDING.value and occupants >= room_capacity:
            raise ConflictError(f"Cannot approve: Room {student.room_number} has reached maximum capacity of {room_capacity} students.")

        student.registration_status = RegistrationStatus.APPROVED.value
        student.approved_by = approver_id
        student.approved_at = datetime.now(timezone.utc)

        student = await self.student_repo.update(student)

        # Log action (Rule 10)
        await self.audit_service.log(
            user_id=approver_id,
            action=AuditAction.APPROVE_STUDENT,
            description=f"Approved self-registration for {student.full_name} (Room {student.room_number})",
            ip_address=ip_address,
        )

        return student

    async def reject_registration(
        self,
        student_id: UUID,
        approver_id: UUID,
        user_role: str,
        user_floor: Optional[int] = None,
        room_start: Optional[str] = None,
        room_end: Optional[str] = None,
        ip_address: Optional[str] = None,
    ) -> Student:
        """
        Reject a pending student self-registration.
        """
        student = await self.student_repo.get_by_id(student_id)
        if not student:
            raise NotFoundError("Student registration")

        # Verify access permission (floor + room range)
        if user_role not in [UserRole.MAIN_LEADER.value, UserRole.MAIN_LEADER]:
            if user_floor is not None and student.floor_number != user_floor:
                raise FloorAccessError(f"Access denied: You only manage Floor {user_floor}")
            if room_start and room_end and not _is_room_in_range(student.room_number, room_start, room_end, user_floor):
                raise RoomAccessError(
                    f"Access denied: You only manage rooms {room_start}–{room_end} on Floor {user_floor}"
                )

        student.registration_status = RegistrationStatus.REJECTED.value
        student.approved_by = approver_id
        student.approved_at = datetime.now(timezone.utc)

        student = await self.student_repo.update(student)

        # Log action (Rule 10)
        await self.audit_service.log(
            user_id=approver_id,
            action=AuditAction.REJECT_STUDENT,
            description=f"Rejected self-registration for {student.full_name} (Room {student.room_number})",
            ip_address=ip_address,
        )

        return student

    async def get_all_links(self) -> List[RegistrationLink]:
        """List all registration links."""
        return await self.repo.get_all()
