import { apiClient } from './api';
import { cloudSyncService } from './cloudSyncService';
import { studentService } from './studentService';
import {
  getRoomCapacity,
  getRoomsForScope,
  isRoomInWingScope,
  formatRoomRangeLabel,
} from '../utils/roomConfig';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://raytyqftzbutisuruylj.supabase.co';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJheXR5cWZ0emJ1dGlzdXJ1eWxqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA3NTc5NzksImV4cCI6MjEwNjMzMzk3OX0.w8jtteL7cll2n4BFr9mbcS9kyvp1tbX8ZPbrhEtbCGI';

const getHeaders = () => ({
  'Content-Type': 'application/json',
  'apikey': SUPABASE_ANON_KEY,
  'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
  'Prefer': 'return=representation',
});

// Seed fallback registration links mapping (Role-based: Main Leader ALL + 4 Wing Leaders)
const MAIN_LEADER_LINK = {
  registration_token: 'all',
  scope_type: 'ALL',
  is_all_access: true,
  wing_leader_name: 'Main Leader (All Floors: PriyankBhai & ShyamBhai)',
  assigned_floor: null,
  allowed_floors: [4, 6],
  room_start: null,
  room_end: null,
  is_active: true,
};

const FALLBACK_LINKS = [
  {
    registration_token: 'wl-a',
    scope_type: 'WING',
    is_all_access: false,
    wing_leader_name: 'Wing Leader A (AryanBhai)',
    assigned_floor: 4,
    room_start: '401',
    room_end: '409',
    is_active: true,
  },
  {
    registration_token: 'wl-b',
    scope_type: 'WING',
    is_all_access: false,
    wing_leader_name: 'Wing Leader B (ShreemadBhai • 410-418 & 4000)',
    assigned_floor: 4,
    room_start: '410',
    room_end: '418',
    extra_rooms: ['4000'],
    is_active: true,
  },
  {
    registration_token: 'wl-c',
    scope_type: 'WING',
    is_all_access: false,
    wing_leader_name: 'Wing Leader C (JeetBhai)',
    assigned_floor: 6,
    room_start: '601',
    room_end: '609',
    is_active: true,
  },
  {
    registration_token: 'wl-d',
    scope_type: 'WING',
    is_all_access: false,
    wing_leader_name: 'Wing Leader D (ParamBhai • 610-618 & 6000)',
    assigned_floor: 6,
    room_start: '610',
    room_end: '618',
    extra_rooms: ['6000'],
    is_active: true,
  },
];

const isMainLeaderToken = (token = '') => {
  const norm = String(token).toLowerCase().trim();
  return norm === 'all' || norm === 'main' || norm === 'main-leader';
};

const isRoomInRange = (roomNumber, roomStart, roomEnd, floorNumber = null) => {
  return isRoomInWingScope(roomNumber, roomStart, roomEnd, floorNumber);
};

export const registrationService = {
  /**
   * Get registration link information and compute live room availability (< 2 capacity).
   */
  getLinkInfo: async (token) => {
    const isAllToken = isMainLeaderToken(token);

    // 1. Try FastAPI backend first (public endpoint, never redirect on 401)
    try {
      const response = await apiClient(`/registration/${token}`, {
        skipAuthRedirect: true,
      });
      if (response && response.registration_token) {
        const allAccess = Boolean(response.is_all_access) || isMainLeaderToken(response.registration_token);
        const allowedFloors = response.allowed_floors && response.allowed_floors.length > 0
          ? response.allowed_floors
          : (allAccess ? [4, 6] : [Number(response.assigned_floor)]);

        // Normalize capacities and guarantee special rooms 4000/6000 exist even against an older backend
        const roomMap = new Map();
        (response.available_rooms || []).forEach((r) => {
          const fNum = Number(r.floor_number ?? response.assigned_floor);
          const rNum = String(r.room_number).trim();
          const capacity = getRoomCapacity(rNum);
          const occupied = Number(r.occupied || 0);
          roomMap.set(`${fNum}_${rNum}`, {
            ...r,
            floor_number: fNum,
            room_number: rNum,
            occupied,
            capacity,
            available_beds: Math.max(0, capacity - occupied),
            is_available: occupied < capacity,
          });
        });

        // Ensure all expected rooms for this role/wing (incl. 4000 & 6000) are present
        const expectedFloors = allAccess ? allowedFloors : [Number(response.assigned_floor)];
        let missingSpecialRoom = false;
        expectedFloors.forEach((fNum) => {
          const expectedRooms = allAccess
            ? getRoomsForScope(fNum)
            : getRoomsForScope(fNum, response.room_start, response.room_end);
          expectedRooms.forEach((rNum) => {
            if (!roomMap.has(`${fNum}_${rNum}`)) {
              missingSpecialRoom = true;
            }
          });
        });

        // Only return backend response directly if it includes all expected rooms; otherwise fall through to live Supabase
        if (!missingSpecialRoom) {
          return {
            ...response,
            scope_type: allAccess ? 'ALL' : 'WING',
            is_all_access: allAccess,
            allowed_floors: allowedFloors,
            available_rooms: Array.from(roomMap.values()),
          };
        }
      }
    } catch (err) {
      console.warn('[RegistrationService] FastAPI link info warning, checking Supabase/fallback:', err?.message);
    }

    // 2. Main Leader ALL-floors/ALL-rooms link (incl. 4000 & 6000)
    if (isAllToken) {
      const occupancyRows = await cloudSyncService.getRoomOccupancyRows(null);
      const availableRooms = [];
      [4, 6].forEach((floorNum) => {
        getRoomsForScope(floorNum).forEach((roomNum) => {
          const capacity = getRoomCapacity(roomNum);
          const count = occupancyRows.filter(
            (s) =>
              Number(s.floor_number) === floorNum &&
              String(s.room_number).trim() === roomNum &&
              s.registration_status !== 'REJECTED'
          ).length;
          availableRooms.push({
            floor_number: floorNum,
            room_number: roomNum,
            occupied: count,
            capacity,
            available_beds: Math.max(0, capacity - count),
            is_available: count < capacity,
          });
        });
      });

      return {
        ...MAIN_LEADER_LINK,
        registration_token: 'all',
        available_rooms: availableRooms,
      };
    }

    // 3. Try Supabase REST API for Wing Leader link
    let linkData = null;
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/registration_links?registration_token=eq.${token}&is_active=eq.true`, {
        method: 'GET',
        headers: getHeaders(),
      });
      if (res.ok) {
        const rows = await res.json();
        if (rows && rows.length > 0) {
          linkData = rows[0];
        }
      }
    } catch (sErr) {
      console.warn('[RegistrationService] Supabase link fetch warning:', sErr?.message);
    }

    // 4. Fallback to mapped Wing Leader link definition
    if (!linkData) {
      const normToken = String(token).toLowerCase();
      linkData = FALLBACK_LINKS.find(
        (l) => l.registration_token === normToken
      );
    }

    if (!linkData) {
      throw new Error(`Registration link '${token}' is invalid or expired.`);
    }

    // Calculate room occupancy from minimal public occupancy rows (6 for 4000/6000, 2 otherwise)
    const occupancyRows = await cloudSyncService.getRoomOccupancyRows(linkData.assigned_floor);
    const roomsList = getRoomsForScope(
      linkData.assigned_floor,
      linkData.room_start,
      linkData.room_end
    );

    const availableRooms = roomsList.map((roomNum) => {
      const capacity = getRoomCapacity(roomNum);
      const count = occupancyRows.filter(
        (s) =>
          Number(s.floor_number) === Number(linkData.assigned_floor) &&
          String(s.room_number).trim() === String(roomNum).trim() &&
          s.registration_status !== 'REJECTED'
      ).length;

      return {
        floor_number: Number(linkData.assigned_floor),
        room_number: roomNum,
        occupied: count,
        capacity,
        available_beds: Math.max(0, capacity - count),
        is_available: count < capacity,
      };
    });

    return {
      registration_token: linkData.registration_token,
      scope_type: 'WING',
      is_all_access: false,
      assigned_floor: Number(linkData.assigned_floor),
      allowed_floors: [Number(linkData.assigned_floor)],
      room_start: linkData.room_start,
      room_end: linkData.room_end,
      room_range_label: formatRoomRangeLabel(
        linkData.assigned_floor,
        linkData.room_start,
        linkData.room_end
      ),
      wing_leader_name: linkData.wing_leader_name,
      is_active: true,
      available_rooms: availableRooms,
    };
  },

  /**
   * Submit student self-registration form.
   */
  submitSelfRegistration: async (token, formData) => {
    // Validate link first
    const linkInfo = await registrationService.getLinkInfo(token);
    const selectedFloor = linkInfo.is_all_access
      ? Number(formData.floor_number)
      : Number(linkInfo.assigned_floor);

    if (linkInfo.is_all_access && ![4, 6].includes(selectedFloor)) {
      throw new Error('Please select a valid floor (Floor 4 or Floor 6).');
    }

    // Check room availability (Max 2 capacity rule)
    const targetRoom = linkInfo.available_rooms.find(
      (r) =>
        Number(r.floor_number ?? linkInfo.assigned_floor) === selectedFloor &&
        String(r.room_number).trim() === String(formData.room_number).trim()
    );

    if (!targetRoom) {
      throw new Error(
        linkInfo.is_all_access
          ? `Room ${formData.room_number} is not valid for Floor ${selectedFloor}.`
          : `Room ${formData.room_number} is not assigned to this Wing Leader link.`
      );
    }

    const roomCapacity = targetRoom.capacity || getRoomCapacity(formData.room_number);
    if (!targetRoom.is_available || targetRoom.occupied >= roomCapacity) {
      throw new Error(`Room ${formData.room_number} is at full capacity (maximum ${roomCapacity} students allowed in this room).`);
    }

    // Auto-approve immediately (no manual approval workflow)
    const payload = {
      ...formData,
      floor_number: selectedFloor,
      registration_status: 'APPROVED',
      approved_at: new Date().toISOString(),
      registered_via_link: token,
      registration_source: 'SELF_REGISTRATION',
    };

    // 1. Try FastAPI backend (public endpoint, never redirect on 401)
    try {
      const response = await apiClient(`/registration/${token}`, {
        method: 'POST',
        body: JSON.stringify(payload),
        skipAuthRedirect: true,
      });
      if (response && response.id) {
        // Guarantee APPROVED status in Supabase even if an older backend returned PENDING
        if (response.registration_status !== 'APPROVED') {
          await cloudSyncService.updateStudent(response.id, {
            registration_status: 'APPROVED',
            approved_at: new Date().toISOString(),
          }).catch(() => {});
        }
        return { ...response, registration_status: 'APPROVED' };
      }
    } catch (err) {
      console.warn('[RegistrationService] FastAPI submit warning, falling back to Supabase Cloud REST:', err?.message);
      if (err.message && (err.message.includes('full capacity') || err.message.includes('already registered'))) {
        throw err;
      }
    }

    // 2. Supabase Cloud Database Insert
    const studentRecord = await cloudSyncService.addStudent({
      ...payload,
      dob: payload.date_of_birth,
      creator_name: linkInfo.wing_leader_name,
    });

    // Notify leader that student registered directly
    await cloudSyncService.addNotification({
      title: 'New Student Registered',
      message: `Name: ${payload.full_name} | Room: ${payload.room_number} (Floor ${payload.floor_number}) | Status: Registered`,
      notification_type: 'NEW_STUDENT',
      student_id: studentRecord.id,
      student_name: payload.full_name,
      student_avatar: payload.profile_picture_url,
      student_phone: payload.student_mobile,
      room_number: payload.room_number,
      floor_number: payload.floor_number,
    });

    return studentRecord;
  },

  /**
   * Get pending student self-registrations for review.
   */
  getPendingRegistrations: async (currentUser = null) => {
    try {
      const res = await apiClient('/registrations/pending');
      if (res && res.pending_registrations) {
        return res.pending_registrations;
      }
    } catch (err) {
      console.warn('[RegistrationService] FastAPI get pending warning, loading from cloud sync:', err?.message);
    }

    const allStudents = await studentService.getAll();
    let pending = allStudents.filter((s) => s.registration_status === 'PENDING');

    const role = (currentUser?.role || '').toUpperCase();
    if (currentUser && role === 'WING_LEADER') {
      const assignedFloor = currentUser.assigned_floor ?? currentUser.floor_number;
      if (assignedFloor !== null && assignedFloor !== undefined) {
        pending = pending.filter((s) => Number(s.floor_number) === Number(assignedFloor));
      }
      if (currentUser.room_start && currentUser.room_end) {
        pending = pending.filter((s) =>
          isRoomInRange(s.room_number, currentUser.room_start, currentUser.room_end, s.floor_number)
        );
      }
    }

    return pending;
  },

  /**
   * Approve a pending student registration.
   */
  approveRegistration: async (studentId) => {
    try {
      const res = await apiClient(`/registrations/${studentId}/approve`, {
        method: 'PATCH',
      });
      if (res) {
        await cloudSyncService.updateStudent(studentId, { registration_status: 'APPROVED' });
        return res;
      }
    } catch (err) {
      console.warn('[RegistrationService] FastAPI approve warning, updating cloud DB:', err?.message);
    }

    const updated = await cloudSyncService.updateStudent(studentId, {
      registration_status: 'APPROVED',
      approved_at: new Date().toISOString(),
    });

    // Notify approved status
    await cloudSyncService.addNotification({
      title: 'Student Registration Approved',
      message: `Registration for ${updated.full_name || 'student'} (Room ${updated.room_number}) has been approved.`,
      notification_type: 'STUDENT_REGISTRATION_APPROVED',
      student_id: studentId,
      student_name: updated.full_name,
    });

    return updated;
  },

  /**
   * Reject a pending student registration.
   */
  rejectRegistration: async (studentId) => {
    try {
      const res = await apiClient(`/registrations/${studentId}/reject`, {
        method: 'PATCH',
      });
      if (res) {
        await cloudSyncService.updateStudent(studentId, { registration_status: 'REJECTED' });
        return res;
      }
    } catch (err) {
      console.warn('[RegistrationService] FastAPI reject warning, updating cloud DB:', err?.message);
    }

    const updated = await cloudSyncService.updateStudent(studentId, {
      registration_status: 'REJECTED',
      approved_at: new Date().toISOString(),
    });

    return updated;
  },

  /**
   * Get all Wing Leader shareable registration links.
   */
  getAllLinks: async () => {
    const baseUrl = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const mainLink = {
      ...MAIN_LEADER_LINK,
      shareable_url: `${baseUrl}/register/${MAIN_LEADER_LINK.registration_token}`,
    };

    try {
      const res = await apiClient('/registration-links');
      if (Array.isArray(res) && res.length > 0) {
        const mapped = res.map((l) => {
          const allAccess = Boolean(l.is_all_access) || isMainLeaderToken(l.registration_token);
          return {
            ...l,
            scope_type: allAccess ? 'ALL' : 'WING',
            is_all_access: allAccess,
            shareable_url: `${baseUrl}/register/${l.registration_token}`,
          };
        });
        const hasMain = mapped.some((l) => l.is_all_access);
        return hasMain ? mapped : [mainLink, ...mapped];
      }
    } catch (err) {
      console.warn('[RegistrationService] FastAPI get links warning, using fallback links:', err?.message);
    }

    return [
      mainLink,
      ...FALLBACK_LINKS.map((l) => ({
        ...l,
        shareable_url: `${baseUrl}/register/${l.registration_token}`,
      })),
    ];
  },

  /**
   * Get logged-in leader's role-based shareable link.
   * - MAIN_LEADER (PriyankBhai, ShyamBhai) -> /register/all (All Floors 4 & 6, All Rooms 401-418 & 601-618)
   * - WING_LEADER -> /register/wl-a|wl-b|wl-c|wl-d (Strictly locked to their assigned floor & rooms)
   */
  getMyLink: async (user = null) => {
    const baseUrl = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const role = (user?.role || '').toUpperCase();

    if (role === 'MAIN_LEADER') {
      return {
        ...MAIN_LEADER_LINK,
        wing_leader_name: user?.full_name
          ? `${user.full_name} (Main Leader • All Floors)`
          : MAIN_LEADER_LINK.wing_leader_name,
        shareable_url: `${baseUrl}/register/${MAIN_LEADER_LINK.registration_token}`,
      };
    }

    const floor = Number(user?.assigned_floor ?? user?.floor_number ?? 4);
    const rStartNum = user?.room_start ? parseInt(String(user.room_start).replace(/\D/g, ''), 10) : null;

    let token = 'wl-a';
    if (floor === 4) {
      token = (rStartNum && rStartNum >= 410) ? 'wl-b' : 'wl-a';
    } else if (floor === 6) {
      token = (rStartNum && rStartNum >= 610) ? 'wl-d' : 'wl-c';
    }

    const found = FALLBACK_LINKS.find((l) => l.registration_token === token) || FALLBACK_LINKS[0];
    const rStart = user?.room_start || found.room_start;
    const rEnd = user?.room_end || found.room_end;

    return {
      ...found,
      scope_type: 'WING',
      is_all_access: false,
      assigned_floor: floor,
      room_start: rStart,
      room_end: rEnd,
      wing_leader_name: user?.full_name || found.wing_leader_name,
      shareable_url: `${baseUrl}/register/${found.registration_token}`,
    };
  },
};
