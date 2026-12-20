/**
 * Single source of truth for hostel floors, rooms, capacities, and wing scopes.
 *
 * Role & room allocation:
 * - PriyankBhai & ShyamBhai (MAIN_LEADER): Floor 4 (401–418, 4000) & Floor 6 (601–618, 6000)
 * - AryanBhai (WING_LEADER, wl-a): Floor 4 (401–409)
 * - ShreemadBhai (WING_LEADER, wl-b): Floor 4 (410–418, 4000 [cap 6])
 * - JeetBhai (WING_LEADER, wl-c): Floor 6 (601–609)
 * - ParamBhai (WING_LEADER, wl-d): Floor 6 (610–618, 6000 [cap 6])
 */

export const DEFAULT_ROOM_CAPACITY = 2;

export const SPECIAL_ROOM_CAPACITIES = {
  '4000': 6,
  '6000': 6,
};

export const SPECIAL_ROOMS_BY_WING = {
  '4_410_418': ['4000'],
  '6_610_618': ['6000'],
};

export const FLOOR_SPECIAL_ROOMS = {
  4: ['4000'],
  6: ['6000'],
};

export const ALL_FLOOR_ROOM_RANGES = {
  4: { start: 401, end: 418 },
  6: { start: 601, end: 618 },
};

export const getRoomCapacity = (roomNumber) => {
  const key = String(roomNumber ?? '').trim();
  return SPECIAL_ROOM_CAPACITIES[key] ?? DEFAULT_ROOM_CAPACITY;
};

export const isSpecialRoom = (roomNumber) => {
  const key = String(roomNumber ?? '').trim();
  return Object.prototype.hasOwnProperty.call(SPECIAL_ROOM_CAPACITIES, key);
};

export const getExtraRoomsForWing = (floorNumber, roomStart, roomEnd) => {
  if (!floorNumber || !roomStart || !roomEnd) return [];
  const key = `${Number(floorNumber)}_${String(roomStart).trim()}_${String(roomEnd).trim()}`;
  return SPECIAL_ROOMS_BY_WING[key] || [];
};

/**
 * Returns the full ordered list of allowed rooms for a floor or wing.
 */
export const getRoomsForScope = (floorNumber, roomStart = null, roomEnd = null) => {
  const floor = Number(floorNumber);
  const rooms = [];

  if (roomStart && roomEnd) {
    const startNum = parseInt(String(roomStart).replace(/\D/g, ''), 10);
    const endNum = parseInt(String(roomEnd).replace(/\D/g, ''), 10);
    if (!Number.isNaN(startNum) && !Number.isNaN(endNum)) {
      for (let r = startNum; r <= endNum; r++) {
        rooms.push(String(r));
      }
    }
    const extra = getExtraRoomsForWing(floor, roomStart, roomEnd);
    extra.forEach((er) => {
      if (!rooms.includes(er)) rooms.push(er);
    });
    return rooms;
  }

  const range = ALL_FLOOR_ROOM_RANGES[floor];
  if (range) {
    for (let r = range.start; r <= range.end; r++) {
      rooms.push(String(r));
    }
  }
  (FLOOR_SPECIAL_ROOMS[floor] || []).forEach((er) => {
    if (!rooms.includes(er)) rooms.push(er);
  });
  return rooms;
};

/**
 * Check if a room number belongs to a leader's assigned floor & room range.
 */
export const isRoomInWingScope = (roomNumber, roomStart, roomEnd, floorNumber = null) => {
  if (!roomStart || !roomEnd || !roomNumber) return true;
  const cleanRoom = String(roomNumber).trim();

  // Check special rooms belonging to this wing (e.g. 4000 for 410-418, 6000 for 610-618)
  if (floorNumber !== null && floorNumber !== undefined) {
    const extra = getExtraRoomsForWing(floorNumber, roomStart, roomEnd);
    if (extra.includes(cleanRoom)) return true;
  } else {
    // Fallback when floorNumber not supplied
    if (cleanRoom === '4000' && String(roomStart).trim() === '410' && String(roomEnd).trim() === '418') {
      return true;
    }
    if (cleanRoom === '6000' && String(roomStart).trim() === '610' && String(roomEnd).trim() === '618') {
      return true;
    }
  }

  const sDigits = parseInt(String(roomStart).replace(/\D/g, ''), 10);
  const eDigits = parseInt(String(roomEnd).replace(/\D/g, ''), 10);
  const rDigits = parseInt(cleanRoom.replace(/\D/g, ''), 10);
  if (!Number.isNaN(sDigits) && !Number.isNaN(eDigits) && !Number.isNaN(rDigits)) {
    return rDigits >= sDigits && rDigits <= eDigits;
  }
  return cleanRoom >= String(roomStart) && cleanRoom <= String(roomEnd);
};

/**
 * Format wing room range label for display (e.g. "410–418 & 4000").
 */
export const formatRoomRangeLabel = (floorNumber, roomStart, roomEnd) => {
  if (!roomStart || !roomEnd) return 'All Rooms';
  const extra = getExtraRoomsForWing(floorNumber, roomStart, roomEnd);
  if (extra.length > 0) {
    return `${roomStart}–${roomEnd} & ${extra.join(', ')}`;
  }
  return `${roomStart}–${roomEnd}`;
};
