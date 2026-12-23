import React, { createContext, useContext, useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { studentService } from '../services/studentService';
import { notificationService } from '../services/notificationService';
import { isBirthdayToday, isBirthdayThisWeek } from '../utils/helpers';
import { useAuth } from './AuthContext';
import { ROLES } from '../utils/constants';
import { getRoomCapacity, isRoomInWingScope } from '../utils/roomConfig';

const StudentContext = createContext();

const getStudentsSignature = (list = []) =>
  list
    .map((s) =>
      [
        s.id,
        s.updated_at || '',
        s.full_name || '',
        s.floor_number ?? '',
        s.room_number || '',
        s.dob || '',
        s.department || '',
        s.student_mobile || '',
        s.is_son_of_ambrish ?? '',
        s.does_puja ?? '',
        s.liked_food || '',
        s.disliked_food || '',
        s.study_year || '',
        s.semester_result || '',
        s.profile_image_url ? s.profile_image_url.length : 0,
      ].join(':')
    )
    .join('|');

export const StudentProvider = ({ children }) => {
  const { user } = useAuth();
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFloor, setSelectedFloor] = useState('ALL');
  const [selectedDept, setSelectedDept] = useState('ALL');
  const lastSignatureRef = useRef('');
  const lastBirthdaySyncDayRef = useRef('');
  const inFlightRef = useRef(false);

  const fetchStudents = useCallback(async (isBackground = false) => {
    if (!user) {
      setStudents([]);
      lastSignatureRef.current = '';
      setLoading(false);
      return;
    }
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    if (!isBackground) setLoading(true);
    try {
      const data = await studentService.getAll();
      const nextSig = getStudentsSignature(data);
      const dataChanged = nextSig !== lastSignatureRef.current;

      // Avoid full-tree re-renders on mobile when cloud data has not changed.
      if (dataChanged) {
        lastSignatureRef.current = nextSig;
        setStudents(data);
      }

      // Sync birthday notifications only when student data changes or once per calendar day.
      const todayKey = new Date().toISOString().slice(0, 10);
      if (dataChanged || lastBirthdaySyncDayRef.current !== todayKey) {
        lastBirthdaySyncDayRef.current = todayKey;
        notificationService.syncBirthdayNotifications(data, user).catch(() => {});
      }
    } catch (error) {
      console.error('Failed to load students:', error);
    } finally {
      inFlightRef.current = false;
      if (!isBackground) setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setStudents([]);
      lastSignatureRef.current = '';
      setLoading(false);
      return;
    }

    fetchStudents(false);

    // Visibility-aware 30s sync interval (pauses completely when phone screen/tab is hidden)
    const syncInterval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchStudents(true);
      }
    }, 30000);

    // Listen for instant local updates, cross-tab storage, and returning to the app
    const handleRefresh = () => {
      fetchStudents(true);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchStudents(true);
      }
    };
    window.addEventListener('storage', handleRefresh);
    window.addEventListener('student_data_changed', handleRefresh);
    window.addEventListener('focus', handleRefresh);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(syncInterval);
      window.removeEventListener('storage', handleRefresh);
      window.removeEventListener('student_data_changed', handleRefresh);
      window.removeEventListener('focus', handleRefresh);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [user, fetchStudents]);

  // Helper to check if a room is in leader's assigned room range (incl. 4000 for 410-418 & 6000 for 610-618)
  const isRoomInScope = useCallback((room, start, end, floor = null) => {
    return isRoomInWingScope(room, start, end, floor);
  }, []);

  // Check if current user has permission to view/edit a given student
  const canAccessStudent = useCallback((student) => {
    if (!user || !student) return false;
    const role = (user.role || '').toUpperCase();
    if (role === ROLES.MAIN_LEADER || role === 'MAIN_LEADER') return true;
    const assignedFloor = user.assigned_floor ?? user.floor_number;
    if (assignedFloor !== null && assignedFloor !== undefined && Number(student.floor_number) !== Number(assignedFloor)) return false;
    return isRoomInScope(student.room_number, user.room_start, user.room_end, student.floor_number);
  }, [user, isRoomInScope]);

  // Calculate live occupancy for a room (6 for rooms 4000/6000, 2 for standard rooms)
  const getRoomOccupancy = useCallback((floor, room, excludeStudentId = null) => {
    const capacity = getRoomCapacity(room);
    if (!room || !floor) {
      return { count: 0, occupied: 0, capacity, isFull: false, availableSlots: capacity, students: [] };
    }
    const roomStudents = students.filter((s) => {
      if (excludeStudentId && s.id === excludeStudentId) return false;
      return (
        Number(s.floor_number) === Number(floor) &&
        String(s.room_number).trim().toLowerCase() === String(room).trim().toLowerCase()
      );
    });
    const count = roomStudents.length;
    return {
      count,
      occupied: count,
      capacity,
      isFull: count >= capacity,
      availableSlots: Math.max(0, capacity - count),
      students: roomStudents,
    };
  }, [students]);

  // Filter based on user role:
  // - Main Leader: can see all students across all floors/wings (incl. 4000 & 6000)
  // - Wing Leader: ONLY sees students allocated to their assigned floor & rooms (incl. 4000 for 410-418, 6000 for 610-618)
  const visibleStudents = useMemo(() => {
    const isMain = (user?.role || '').toUpperCase() === ROLES.MAIN_LEADER;
    const assignedFloor = user?.assigned_floor ?? user?.floor_number;
    const roomStart = user?.room_start;
    const roomEnd = user?.room_end;

    return students.filter((student) => {
      // 1. Role-based scoping
      if (!isMain) {
        if (assignedFloor !== null && assignedFloor !== undefined && Number(student.floor_number) !== Number(assignedFloor)) return false;
        if (roomStart && roomEnd && !isRoomInScope(student.room_number, roomStart, roomEnd, student.floor_number)) {
          return false;
        }
      } else if (selectedFloor !== 'ALL') {
        if (Number(student.floor_number) !== Number(selectedFloor)) return false;
      }

      // 2. Department filter
      if (selectedDept !== 'ALL' && student.department !== selectedDept) {
        return false;
      }

      // 3. Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = student.full_name?.toLowerCase().includes(q);
        const matchesRoom = student.room_number?.toLowerCase().includes(q);
        const matchesDept = student.department?.toLowerCase().includes(q);
        const matchesCollege = student.college_name?.toLowerCase().includes(q);
        const matchesMobile = student.student_mobile?.includes(q);
        const matchesCreator = student.creator_name?.toLowerCase().includes(q);
        if (!matchesName && !matchesRoom && !matchesDept && !matchesCollege && !matchesMobile && !matchesCreator) {
          return false;
        }
      }

      return true;
    });
  }, [students, user, selectedFloor, selectedDept, searchQuery, isRoomInScope]);

  const addStudent = useCallback(async (studentData) => {
    const created = await studentService.create(studentData, user);
    await fetchStudents(true);
    return created;
  }, [user, fetchStudents]);

  const updateStudent = useCallback(async (id, studentData) => {
    const updated = await studentService.update(id, studentData);
    await fetchStudents(true);
    return updated;
  }, [fetchStudents]);

  const deleteStudent = useCallback(async (id) => {
    await studentService.delete(id);
    await fetchStudents(true);
  }, [fetchStudents]);

  const clearAllStudents = useCallback(async () => {
    await studentService.clearAll();
    await fetchStudents(true);
  }, [fetchStudents]);

  // Metrics
  const stats = useMemo(() => {
    const isMain = (user?.role || '').toUpperCase() === ROLES.MAIN_LEADER;
    const scopedList = isMain ? students : visibleStudents;

    const todayBirthdays = scopedList.filter((s) => isBirthdayToday(s.dob));
    const weekBirthdays = scopedList.filter((s) => isBirthdayThisWeek(s.dob));
    const floorCounts = { 4: 0, 6: 0 };
    scopedList.forEach((s) => {
      if (floorCounts[s.floor_number] !== undefined) {
        floorCounts[s.floor_number]++;
      }
    });

    return {
      totalStudents: scopedList.length,
      todayBirthdaysCount: todayBirthdays.length,
      weekBirthdaysCount: weekBirthdays.length,
      floorCounts,
      todayBirthdays,
      weekBirthdays,
    };
  }, [students, visibleStudents, user]);

  const value = useMemo(() => ({
    students,
    visibleStudents,
    loading,
    searchQuery,
    setSearchQuery,
    selectedFloor,
    setSelectedFloor,
    selectedDept,
    setSelectedDept,
    fetchStudents,
    addStudent,
    updateStudent,
    deleteStudent,
    clearAllStudents,
    stats,
    getRoomOccupancy,
    canAccessStudent,
    isRoomInScope,
  }), [
    students,
    visibleStudents,
    loading,
    searchQuery,
    selectedFloor,
    selectedDept,
    fetchStudents,
    addStudent,
    updateStudent,
    deleteStudent,
    clearAllStudents,
    stats,
    getRoomOccupancy,
    canAccessStudent,
    isRoomInScope,
  ]);

  return (
    <StudentContext.Provider value={value}>
      {children}
    </StudentContext.Provider>
  );
};

export const useStudents = () => useContext(StudentContext);
