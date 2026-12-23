export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://hari-shaurab-hostel.onrender.com/api/v1';

export const ROLES = {
  MAIN_LEADER: 'MAIN_LEADER',
  WING_LEADER: 'WING_LEADER',
};

export const ROLE_LABELS = {
  [ROLES.MAIN_LEADER]: 'Floor 6 Group Leader (Full Access)',
  [ROLES.WING_LEADER]: 'Floor 4 Wing Leader (Floor Specific)',
};

export const FLOORS = [4, 6];

export const DEPARTMENTS = [
  'Computer Science & Engineering',
  'Information Technology',
  'Electronics & Communication',
  'Mechanical Engineering',
  'Civil Engineering',
  'Electrical Engineering',
  'Chemical Engineering',
  'Business Administration (MBA)',
  'Commerce & Finance',
  'Applied Sciences'
];

export const COLLEGES = [
  'Hari-Saurabh Institute of Technology'
];

export const NOTIFICATION_TYPES = {
  BIRTHDAY_REMINDER: 'BIRTHDAY_REMINDER',
  BIRTHDAY_ALERT: 'BIRTHDAY_ALERT',
  SYSTEM_ALERT: 'SYSTEM_ALERT',
  NEW_STUDENT: 'NEW_STUDENT',
};

export const INITIAL_STUDENTS = [];


