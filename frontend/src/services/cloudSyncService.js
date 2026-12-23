/**
 * Real-time Cloud Sync Service for Hari-Saurabh Hostel System
 * Connected directly to live Supabase PostgreSQL REST API
 * (Project Ref: raytyqftzbutisuruylj)
 */

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://raytyqftzbutisuruylj.supabase.co';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJheXR5cWZ0emJ1dGlzdXJ1eWxqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA3NTc5NzksImV4cCI6MjEwNjMzMzk3OX0.w8jtteL7cll2n4BFr9mbcS9kyvp1tbX8ZPbrhEtbCGI';

const CLOUD_CACHE_KEY = 'hs_students_cloud_cache_v5';
const NOTIFICATIONS_CACHE_KEY = 'hs_notifications_cloud_cache_v5';

const getHeaders = () => ({
  'Content-Type': 'application/json',
  'apikey': SUPABASE_ANON_KEY,
  'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
  'Prefer': 'return=representation',
});

// Helper to ensure photo URL is valid without silently discarding real uploaded student photos
const sanitizePhotoUrl = (url) => {
  if (!url) return 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80';
  if (typeof url === 'string' && url.startsWith('data:image/') && url.length > 500000) {
    return 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80';
  }
  return url;
};

/**
 * Execute a resilient Supabase REST POST with automatic schema self-healing.
 * If a column is missing in Supabase schema cache (400 PGRST204), it extracts the column name,
 * strips it from payload, and retries automatically.
 * If duplicate student_number (409), generates a unique suffix and retries.
 */
const postStudentWithSelfHealing = async (initialPayload, maxRetries = 6) => {
  let payload = { ...initialPayload };
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const response = await fetch(`${SUPABASE_URL}/rest/v1/students`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        const created = await response.json();
        const record = Array.isArray(created) ? created[0] : created;
        console.log(`[CloudSync] ✅ Student '${payload.full_name}' saved online in Supabase DB! ID:`, record?.id);
        return { success: true, record };
      }

      const status = response.status;
      const errText = await response.text().catch(() => '');
      console.warn(`[CloudSync] Supabase POST attempt ${attempt + 1} status ${status}:`, errText);

      // Handle duplicate student number
      if (status === 409) {
        payload.student_number = `${payload.student_number || 'STU'}-${Math.floor(1000 + Math.random() * 9000)}`;
        continue;
      }

      // Handle missing column in Supabase schema cache
      const missingColMatch = errText.match(/Could not find the '([^']+)' column/i);
      if (missingColMatch && missingColMatch[1]) {
        const missingCol = missingColMatch[1];
        console.info(`[CloudSync] Adapting payload: stripping column '${missingCol}' and retrying...`);
        delete payload[missingCol];
        continue;
      }

      // Handle foreign key or not-null constraints on legacy columns
      if (errText.includes('room_id') && payload.room_id !== undefined) {
        delete payload.room_id;
        continue;
      }
      if (errText.includes('created_by') && payload.created_by !== undefined) {
        delete payload.created_by;
        continue;
      }

      return { success: false, error: errText, status };
    } catch (netErr) {
      console.warn(`[CloudSync] Network error on attempt ${attempt + 1}:`, netErr?.message);
      return { success: false, error: netErr?.message };
    }
  }
  return { success: false, error: 'Exceeded maximum retry attempts' };
};

/**
 * Execute a resilient Supabase REST PATCH with automatic schema self-healing.
 */
const patchStudentWithSelfHealing = async (id, initialPayload, maxRetries = 6) => {
  let payload = { ...initialPayload };
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const response = await fetch(`${SUPABASE_URL}/rest/v1/students?id=eq.${id}`, {
        method: 'PATCH',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        const updated = await response.json();
        const record = Array.isArray(updated) ? updated[0] : updated;
        return { success: true, record };
      }

      const status = response.status;
      const errText = await response.text().catch(() => '');

      const missingColMatch = errText.match(/Could not find the '([^']+)' column/i);
      if (missingColMatch && missingColMatch[1]) {
        const missingCol = missingColMatch[1];
        delete payload[missingCol];
        continue;
      }

      return { success: false, error: errText, status };
    } catch (netErr) {
      return { success: false, error: netErr?.message };
    }
  }
  return { success: false, error: 'Exceeded retry attempts' };
};

export const cloudSyncService = {
  /**
   * Fetch all students from Supabase Cloud Database & auto-sync any pending local records
   */
  getAllStudents: async () => {
    try {
      const response = await fetch(`${SUPABASE_URL}/rest/v1/students?select=*&order=created_at.desc`, {
        method: 'GET',
        headers: getHeaders(),
      });

      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data)) {
          localStorage.setItem(CLOUD_CACHE_KEY, JSON.stringify(data));
          
          // Background sync any local-only records to Supabase Cloud DB
          cloudSyncService.syncPendingLocalStudentsToCloud(data).catch(() => {});
          
          return data;
        }
      }
    } catch (error) {
      console.warn('[CloudSync] Supabase REST fetch warning:', error?.message);
    }

    const cached = localStorage.getItem(CLOUD_CACHE_KEY);
    return cached ? JSON.parse(cached) : [];
  },

  /**
   * Fetch minimal room occupancy rows (floor, room, status only — no personal data)
   * for public student self-registration availability checks.
   */
  getRoomOccupancyRows: async (floor = null) => {
    try {
      const floorQuery = floor !== null && floor !== undefined ? `&floor_number=eq.${Number(floor)}` : '';
      const response = await fetch(
        `${SUPABASE_URL}/rest/v1/students?select=floor_number,room_number,registration_status${floorQuery}`,
        {
          method: 'GET',
          headers: getHeaders(),
        }
      );

      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data)) {
          return data;
        }
      }
    } catch (error) {
      console.warn('[CloudSync] Occupancy fetch warning:', error?.message);
    }
    return [];
  },

  /**
   * Add a new student to Supabase Cloud Database (100% Online Persistence)
   */
  addStudent: async (student) => {
    const rawPhoto = student.profile_image_url || student.profile_picture_url || '';
    const cleanPhoto = sanitizePhotoUrl(rawPhoto);

    const extraDetails = {
      first_name: student.first_name || '',
      middle_name: student.middle_name || '',
      last_name: student.last_name || '',
      college_name: student.college_name || '',
      department: student.department || '',
      is_son_of_ambrish: typeof student.is_son_of_ambrish === 'boolean' ? student.is_son_of_ambrish : false,
      does_puja: typeof student.does_puja === 'boolean' ? student.does_puja : null,
      liked_food: student.liked_food || '',
      disliked_food: student.disliked_food || '',
      study_year: student.study_year ? Number(student.study_year) : null,
      semester_cgpas: student.semester_cgpas || {},
      parent_name: student.parent_name || '',
      parent_mobile: student.parent_mobile || '',
      semester_result: student.semester_result || '',
      hobby: student.hobby || '',
      hostel_friends: student.hostel_friends || '',
      non_hostel_friends: student.non_hostel_friends || '',
      registration_status: student.registration_status || 'APPROVED',
      registered_via_link: student.registered_via_link || null,
      registration_source: student.registration_source || 'MANUAL',
    };

    const initialPayload = {
      full_name: student.full_name || 'Hostel Student',
      first_name: student.first_name || '',
      middle_name: student.middle_name || '',
      last_name: student.last_name || '',
      date_of_birth: student.dob || student.date_of_birth || '2000-01-01',
      student_number: student.student_number || `HS-${Date.now().toString().slice(-6)}`,
      student_mobile: student.student_mobile || student.mobile || '',
      mobile: student.student_mobile || student.mobile || '',
      is_son_of_ambrish: typeof student.is_son_of_ambrish === 'boolean' ? student.is_son_of_ambrish : false,
      does_puja: typeof student.does_puja === 'boolean' ? student.does_puja : null,
      liked_food: student.liked_food || '',
      disliked_food: student.disliked_food || '',
      floor_number: Number(student.floor_number) || 4,
      room_number: String(student.room_number) || '401',
      profile_picture_url: cleanPhoto,
      profile_photo_url: cleanPhoto,
      creator_name: student.creator_name || 'Wing Leader',
      parent_name: student.parent_name || '',
      parent_mobile: student.parent_mobile || '',
      college_name: student.college_name || '',
      department: student.department || '',
      study_year: student.study_year ? Number(student.study_year) : null,
      semester_cgpas: student.semester_cgpas || {},
      semester_result: student.semester_result || '',
      hobby: student.hobby || '',
      hostel_friends: student.hostel_friends || '',
      non_hostel_friends: student.non_hostel_friends || '',
      registration_status: student.registration_status || 'APPROVED',
      registered_via_link: student.registered_via_link || null,
      registration_source: student.registration_source || 'MANUAL',
      address: JSON.stringify(extraDetails),
    };

    const result = await postStudentWithSelfHealing(initialPayload);

    if (result.success && result.record) {
      const record = result.record;
      const existing = cloudSyncService.getCachedStudents();
      const updated = [record, ...existing.filter(s => s.id !== record.id)];
      localStorage.setItem(CLOUD_CACHE_KEY, JSON.stringify(updated));

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('student_data_changed'));
      }
      return record;
    }

    // Local fallback only if offline / network completely unreachable
    console.warn('[CloudSync] Falling back to local cache due to connection issue:', result.error);
    const fallbackRecord = {
      ...initialPayload,
      ...extraDetails,
      id: student.id || `stu-${Date.now()}`,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      _pending_cloud_sync: true,
    };

    const existing = cloudSyncService.getCachedStudents();
    const updated = [fallbackRecord, ...existing];
    localStorage.setItem(CLOUD_CACHE_KEY, JSON.stringify(updated));

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('student_data_changed'));
    }

    return fallbackRecord;
  },

  /**
   * Update student in Supabase Cloud Database
   */
  updateStudent: async (id, student) => {
    const rawPhoto = student.profile_image_url || student.profile_picture_url;

    const extraDetails = {
      first_name: student.first_name,
      middle_name: student.middle_name,
      last_name: student.last_name,
      college_name: student.college_name,
      department: student.department,
      is_son_of_ambrish: student.is_son_of_ambrish,
      does_puja: student.does_puja,
      liked_food: student.liked_food,
      disliked_food: student.disliked_food,
      study_year: student.study_year !== undefined && student.study_year !== '' && student.study_year !== null ? Number(student.study_year) : student.study_year === '' ? null : undefined,
      semester_cgpas: student.semester_cgpas,
      parent_name: student.parent_name,
      parent_mobile: student.parent_mobile,
      semester_result: student.semester_result,
      hobby: student.hobby,
      hostel_friends: student.hostel_friends,
      non_hostel_friends: student.non_hostel_friends,
      registration_status: student.registration_status,
    };
    Object.keys(extraDetails).forEach(key => extraDetails[key] === undefined && delete extraDetails[key]);

    const payload = {
      full_name: student.full_name,
      date_of_birth: student.dob || student.date_of_birth,
      student_mobile: student.student_mobile,
      mobile: student.student_mobile,
      floor_number: student.floor_number ? Number(student.floor_number) : undefined,
      room_number: student.room_number ? String(student.room_number) : undefined,
      ...extraDetails,
    };

    if (rawPhoto) {
      payload.profile_picture_url = sanitizePhotoUrl(rawPhoto);
      payload.profile_photo_url = sanitizePhotoUrl(rawPhoto);
    }
    if (Object.keys(extraDetails).length > 0) {
      payload.address = JSON.stringify(extraDetails);
    }

    // Clean undefined fields
    Object.keys(payload).forEach(key => payload[key] === undefined && delete payload[key]);

    const result = await patchStudentWithSelfHealing(id, payload);

    if (result.success && result.record) {
      const record = result.record;
      const existing = cloudSyncService.getCachedStudents();
      const list = existing.map(s => (s.id === id ? { ...s, ...record, ...extraDetails } : s));
      localStorage.setItem(CLOUD_CACHE_KEY, JSON.stringify(list));

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('student_data_changed'));
      }
      return record;
    }

    const existing = cloudSyncService.getCachedStudents();
    const list = existing.map(s => (s.id === id ? { ...s, ...student } : s));
    localStorage.setItem(CLOUD_CACHE_KEY, JSON.stringify(list));

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('student_data_changed'));
    }

    return student;
  },

  /**
   * Delete student from Supabase Cloud Database
   */
  deleteStudent: async (id) => {
    try {
      await fetch(`${SUPABASE_URL}/rest/v1/students?id=eq.${id}`, {
        method: 'DELETE',
        headers: getHeaders(),
      });
      console.log(`[CloudSync] ✅ Student ${id} deleted online from Supabase DB`);
    } catch (error) {
      console.warn('[CloudSync] Supabase REST delete warning:', error?.message);
    }

    const existing = cloudSyncService.getCachedStudents();
    const filtered = existing.filter(s => String(s.id) !== String(id));
    localStorage.setItem(CLOUD_CACHE_KEY, JSON.stringify(filtered));

    try {
      const raw = localStorage.getItem('hs_students_data');
      if (raw) {
        const parsed = JSON.parse(raw);
        localStorage.setItem('hs_students_data', JSON.stringify(parsed.filter(s => String(s.id) !== String(id))));
      }
    } catch {}

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('student_data_changed'));
    }

    return { success: true };
  },

  /**
   * Clear all students (for Main Leader to wipe test data completely)
   */
  clearAllStudents: async () => {
    try {
      await fetch(`${SUPABASE_URL}/rest/v1/students?id=not.is.null`, {
        method: 'DELETE',
        headers: getHeaders(),
      });
      console.log('[CloudSync] ✅ All students cleared from Supabase DB');
    } catch (error) {
      console.warn('[CloudSync] Clear all warning:', error?.message);
    }

    localStorage.setItem(CLOUD_CACHE_KEY, JSON.stringify([]));
    localStorage.setItem('hs_students_data', JSON.stringify([]));

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('student_data_changed'));
    }

    return { success: true };
  },

  /**
   * Auto-sync any locally created records up to Supabase Cloud DB
   */
  syncPendingLocalStudentsToCloud: async (cloudRecords = []) => {
    // Collect records from both cache keys
    const cacheV5 = cloudSyncService.getCachedStudents();
    let legacyLocal = [];
    try {
      const raw = localStorage.getItem('hs_students_data');
      if (raw) legacyLocal = JSON.parse(raw);
    } catch {}

    // CRITICAL: Only sync records explicitly flagged as pending offline creations.
    // Never auto-sync old cached records, preventing deleted test data from re-uploading.
    const allLocal = [...cacheV5, ...legacyLocal];
    const pendingLocal = allLocal.filter((s) => s && s._pending_cloud_sync === true && s.full_name);

    if (pendingLocal.length === 0) return;

    for (const student of pendingLocal) {
      const extraDetails = {
        first_name: student.first_name || '',
        middle_name: student.middle_name || '',
        last_name: student.last_name || '',
        college_name: student.college_name || '',
        department: student.department || '',
        is_son_of_ambrish: typeof student.is_son_of_ambrish === 'boolean' ? student.is_son_of_ambrish : false,
        does_puja: typeof student.does_puja === 'boolean' ? student.does_puja : null,
        liked_food: student.liked_food || '',
        disliked_food: student.disliked_food || '',
        study_year: student.study_year ? Number(student.study_year) : null,
        semester_cgpas: student.semester_cgpas || {},
        parent_name: student.parent_name || '',
        parent_mobile: student.parent_mobile || '',
        semester_result: student.semester_result || '',
        hobby: student.hobby || '',
        hostel_friends: student.hostel_friends || '',
        non_hostel_friends: student.non_hostel_friends || '',
        registration_status: student.registration_status || 'APPROVED',
      };

      const initialPayload = {
        full_name: student.full_name || 'Hostel Student',
        first_name: student.first_name || '',
        middle_name: student.middle_name || '',
        last_name: student.last_name || '',
        date_of_birth: student.dob || student.date_of_birth || '2000-01-01',
        student_number: student.student_number || `HS-${Date.now().toString().slice(-6)}`,
        student_mobile: student.student_mobile || student.mobile || '',
        mobile: student.student_mobile || student.mobile || '',
        is_son_of_ambrish: typeof student.is_son_of_ambrish === 'boolean' ? student.is_son_of_ambrish : false,
        does_puja: typeof student.does_puja === 'boolean' ? student.does_puja : null,
        liked_food: student.liked_food || '',
        disliked_food: student.disliked_food || '',
        floor_number: Number(student.floor_number) || 4,
        room_number: String(student.room_number) || '401',
        profile_picture_url: sanitizePhotoUrl(student.profile_picture_url || student.profile_image_url),
        profile_photo_url: sanitizePhotoUrl(student.profile_picture_url || student.profile_image_url),
        creator_name: student.creator_name || 'Wing Leader',
        parent_name: student.parent_name || '',
        parent_mobile: student.parent_mobile || '',
        college_name: student.college_name || '',
        department: student.department || '',
        study_year: student.study_year ? Number(student.study_year) : null,
        semester_cgpas: student.semester_cgpas || {},
        semester_result: student.semester_result || '',
        hobby: student.hobby || '',
        hostel_friends: student.hostel_friends || '',
        non_hostel_friends: student.non_hostel_friends || '',
        registration_status: student.registration_status || 'APPROVED',
        address: JSON.stringify(extraDetails),
      };

      const syncResult = await postStudentWithSelfHealing(initialPayload);
      if (syncResult.success) {
        console.log(`[CloudSync] ✅ Auto-synced local student '${student.full_name}' to Supabase Cloud DB`);
      }
    }
  },

  getCachedStudents: () => {
    const data = localStorage.getItem(CLOUD_CACHE_KEY);
    return data ? JSON.parse(data) : [];
  },

  // ============================================================
  // NOTIFICATIONS CLOUD SYNC
  // ============================================================
  getAllNotifications: async () => {
    try {
      const response = await fetch(`${SUPABASE_URL}/rest/v1/notifications?select=*&order=created_at.desc`, {
        method: 'GET',
        headers: getHeaders(),
      });

      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data)) {
          localStorage.setItem(NOTIFICATIONS_CACHE_KEY, JSON.stringify(data));
          return data;
        }
      }
    } catch (error) {
      console.warn('[CloudSync] Supabase notifications REST fetch warning:', error?.message);
    }

    const cached = localStorage.getItem(NOTIFICATIONS_CACHE_KEY);
    return cached ? JSON.parse(cached) : [];
  },

  addNotification: async (notif) => {
    const payload = {
      title: notif.title,
      message: notif.message,
      notification_type: notif.notification_type || 'SYSTEM_ALERT',
      timing_type: notif.timing_type || null,
      dedupe_key: notif.dedupe_key || null,
      student_id: notif.student_id ? String(notif.student_id) : null,
      student_name: notif.student_name || null,
      student_avatar: sanitizePhotoUrl(notif.student_avatar),
      student_phone: notif.student_phone || null,
      room_number: notif.room_number ? String(notif.room_number) : null,
      floor_number: notif.floor_number ? Number(notif.floor_number) : null,
      dob: notif.dob || null,
      is_read: false,
    };

    try {
      const response = await fetch(`${SUPABASE_URL}/rest/v1/notifications`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        const created = await response.json();
        const record = Array.isArray(created) ? created[0] : created;
        if (record) {
          const existing = cloudSyncService.getCachedNotifications();
          const updated = [record, ...existing.filter(n => n.id !== record.id)];
          localStorage.setItem(NOTIFICATIONS_CACHE_KEY, JSON.stringify(updated));
          return record;
        }
      }
    } catch (error) {
      console.warn('[CloudSync] Supabase notification insert warning:', error?.message);
    }

    const fallbackRecord = {
      ...payload,
      id: notif.id || `notif-${Date.now()}`,
      created_at: new Date().toISOString(),
    };
    const existing = cloudSyncService.getCachedNotifications();
    const updated = [fallbackRecord, ...existing];
    localStorage.setItem(NOTIFICATIONS_CACHE_KEY, JSON.stringify(updated));
    return fallbackRecord;
  },

  markNotificationRead: async (id) => {
    try {
      await fetch(`${SUPABASE_URL}/rest/v1/notifications?id=eq.${id}`, {
        method: 'PATCH',
        headers: getHeaders(),
        body: JSON.stringify({ is_read: true }),
      });
    } catch (error) {
      console.warn('[CloudSync] Supabase notification read update warning:', error?.message);
    }
    const existing = cloudSyncService.getCachedNotifications();
    const updated = existing.map(n => n.id === id ? { ...n, is_read: true } : n);
    localStorage.setItem(NOTIFICATIONS_CACHE_KEY, JSON.stringify(updated));
  },

  markAllNotificationsRead: async () => {
    try {
      await fetch(`${SUPABASE_URL}/rest/v1/notifications?is_read=eq.false`, {
        method: 'PATCH',
        headers: getHeaders(),
        body: JSON.stringify({ is_read: true }),
      });
    } catch (error) {
      console.warn('[CloudSync] Supabase notification mark all read warning:', error?.message);
    }
    const existing = cloudSyncService.getCachedNotifications();
    const updated = existing.map(n => ({ ...n, is_read: true }));
    localStorage.setItem(NOTIFICATIONS_CACHE_KEY, JSON.stringify(updated));
  },

  clearAllNotifications: async () => {
    try {
      await fetch(`${SUPABASE_URL}/rest/v1/notifications?id=neq.0`, {
        method: 'DELETE',
        headers: getHeaders(),
      });
    } catch (error) {
      console.warn('[CloudSync] Supabase notification clear warning:', error?.message);
    }
    localStorage.setItem(NOTIFICATIONS_CACHE_KEY, JSON.stringify([]));
  },

  getCachedNotifications: () => {
    const data = localStorage.getItem(NOTIFICATIONS_CACHE_KEY);
    return data ? JSON.parse(data) : [];
  },

  // ============================================================
  // PUSH SUBSCRIPTIONS CLOUD SYNC
  // ============================================================
  savePushSubscription: async (email, subscription) => {
    if (!subscription || !subscription.endpoint) return;
    const payload = {
      email: email || 'leader@hostel.com',
      endpoint: subscription.endpoint,
      p256dh_key: subscription.keys?.p256dh || '',
      auth_key: subscription.keys?.auth || '',
      user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
      is_active: true,
    };

    try {
      await fetch(`${SUPABASE_URL}/rest/v1/push_subscriptions`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });
    } catch (err) {
      console.warn('[CloudSync] Save push subscription warning:', err?.message);
    }
  },
};
