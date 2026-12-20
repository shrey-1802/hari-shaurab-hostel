"""
Single source of truth for hostel floors, rooms, capacities, and wing scopes.
- Rooms 4000 (Floor 4, ShreemadBhai wing) & 6000 (Floor 6, ParamBhai wing) have capacity 6.
- All standard rooms (401–418, 601–618) have capacity 2.
"""
from typing import List, Optional, Tuple

DEFAULT_ROOM_CAPACITY = 2

SPECIAL_ROOM_CAPACITIES = {
    "4000": 6,
    "6000": 6,
}

SPECIAL_ROOMS_BY_WING = {
    (4, "410", "418"): ["4000"],
    (6, "610", "618"): ["6000"],
}

FLOOR_SPECIAL_ROOMS = {
    4: ["4000"],
    6: ["6000"],
}

ALL_FLOOR_ROOM_RANGES: dict[int, Tuple[int, int]] = {
    4: (401, 418),
    6: (601, 618),
}


def get_room_capacity(room_number: str) -> int:
    return SPECIAL_ROOM_CAPACITIES.get(str(room_number).strip(), DEFAULT_ROOM_CAPACITY)


def get_extra_rooms_for_wing(
    floor_number: Optional[int], room_start: Optional[str], room_end: Optional[str]
) -> List[str]:
    if floor_number is None or not room_start or not room_end:
        return []
    return SPECIAL_ROOMS_BY_WING.get(
        (int(floor_number), str(room_start).strip(), str(room_end).strip()),
        [],
    )


def get_rooms_for_scope(
    floor_number: int,
    room_start: Optional[str] = None,
    room_end: Optional[str] = None,
) -> List[str]:
    floor = int(floor_number)
    rooms: List[str] = []

    if room_start and room_end:
        s_digits = "".join(filter(str.isdigit, str(room_start)))
        e_digits = "".join(filter(str.isdigit, str(room_end)))
        if s_digits and e_digits:
            for r in range(int(s_digits), int(e_digits) + 1):
                rooms.append(str(r))
        else:
            rooms.extend([str(room_start), str(room_end)])

        for extra in get_extra_rooms_for_wing(floor, room_start, room_end):
            if extra not in rooms:
                rooms.append(extra)
        return rooms

    if floor in ALL_FLOOR_ROOM_RANGES:
        start_num, end_num = ALL_FLOOR_ROOM_RANGES[floor]
        for r in range(start_num, end_num + 1):
            rooms.append(str(r))
    for extra in FLOOR_SPECIAL_ROOMS.get(floor, []):
        if extra not in rooms:
            rooms.append(extra)
    return rooms


def is_room_in_wing_scope(
    room_number: str,
    room_start: Optional[str],
    room_end: Optional[str],
    floor_number: Optional[int] = None,
) -> bool:
    if not room_start or not room_end or not room_number:
        return True
    clean_room = str(room_number).strip()

    extra_rooms = get_extra_rooms_for_wing(floor_number, room_start, room_end)
    if clean_room in extra_rooms:
        return True

    r_digits = "".join(filter(str.isdigit, clean_room))
    s_digits = "".join(filter(str.isdigit, str(room_start)))
    e_digits = "".join(filter(str.isdigit, str(room_end)))
    if r_digits and s_digits and e_digits:
        return int(s_digits) <= int(r_digits) <= int(e_digits)
    return str(room_start) <= clean_room <= str(room_end)
