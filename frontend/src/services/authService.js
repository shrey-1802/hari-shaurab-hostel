/**
 * Hardened Authentication Service:
 * - Authenticates strictly against the FastAPI backend (`/auth/login`) OR
 *   Supabase Auth (`/auth/v1/token?grant_type=password`) with real password verification.
 * - REMOVED insecure offline `inputPassword.length >= 6` bypass.
 * - REMOVED insecure localStorage self-registration privilege escalation (`role: MAIN_LEADER`).
 * - Authoritative role / floor / room scope is always loaded from `public.profiles`.
 */
import { apiClient, setToken, removeToken } from './api';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://raytyqftzbutisuruylj.supabase.co';
// Supabase anon key is intentionally public (scoped by Supabase Auth + RLS);
// fallback matches cloudSyncService.js so Vercel builds work even if env vars aren't set yet.
const SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJheXR5cWZ0emJ1dGlzdXJ1eWxqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA3NTc5NzksImV4cCI6MjEwNjMzMzk3OX0.w8jtteL7cll2n4BFr9mbcS9kyvp1tbX8ZPbrhEtbCGI';

// Public metadata only (zero passwords). Used for display/reference only, never for auth bypass.
export const LEADER_ACCOUNTS = [
  {
    id: 'usr-main-01',
    email: 'priyankshah3690@gmail.com',
    full_name: 'PriyankBhai',
    role: 'MAIN_LEADER',
    assigned_floor: null,
    room_start: null,
    room_end: null,
    label: 'Main Leader 1 (All Floors)',
  },
  {
    id: 'usr-main-02',
    email: 'shyamviththalani@gmail.com',
    full_name: 'ShyamBhai',
    role: 'MAIN_LEADER',
    assigned_floor: null,
    room_start: null,
    room_end: null,
    label: 'Main Leader 2 (All Floors)',
  },
  {
    id: 'usr-wing-4a',
    email: 'aryansinhc673@gmail.com',
    full_name: 'AryanBhai (Floor 4: 401-409)',
    role: 'WING_LEADER',
    assigned_floor: 4,
    room_start: '401',
    room_end: '409',
    label: 'Floor 4 Leader (401–409)',
  },
  {
    id: 'usr-wing-4b',
    email: 'shreemadgandhi369@gmail.com',
    full_name: 'ShreemadBhai (Floor 4: 410-418)',
    role: 'WING_LEADER',
    assigned_floor: 4,
    room_start: '410',
    room_end: '418',
    label: 'Floor 4 Leader (410–418 & 4000)',
  },
  {
    id: 'usr-wing-6a',
    email: 'jeetsinhsolanki749@gmail.com',
    full_name: 'JeetBhai (Floor 6: 601-609)',
    role: 'WING_LEADER',
    assigned_floor: 6,
    room_start: '601',
    room_end: '609',
    label: 'Floor 6 Leader (601–609)',
  },
  {
    id: 'usr-wing-6b',
    email: 'patelparam2111@gmail.com',
    full_name: 'ParamBhai (Floor 6: 610-618)',
    role: 'WING_LEADER',
    assigned_floor: 6,
    room_start: '610',
    room_end: '618',
    label: 'Floor 6 Leader (610–618 & 6000)',
  },
];

const loginViaSupabaseAuth = async (email, password) => {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error('Authentication service is not configured.');
  }

  const authRes = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  });

  if (!authRes.ok) {
    // Generic message prevents account enumeration
    throw new Error('Invalid email or password.');
  }

  const authData = await authRes.json();
  const supaUser = authData?.user;
  const accessToken = authData?.access_token;

  if (!supaUser?.id || !accessToken) {
    throw new Error('Authentication failed. Please try again.');
  }

  // Fetch authoritative role & room scope from `public.profiles`
  const profRes = await fetch(
    `${SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(supaUser.id)}&select=id,email,full_name,role,floor_number,assigned_floor,room_start,room_end,is_active&limit=1`,
    {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!profRes.ok) {
    throw new Error('Unable to load authorized leader profile.');
  }

  const rows = await profRes.json();
  const profile = Array.isArray(rows) ? rows[0] : null;
  if (!profile) {
    throw new Error('Leader profile not found. Contact administrator.');
  }
  if (profile.is_active === false) {
    throw new Error('This account has been deactivated.');
  }

  const floorVal = profile.floor_number ?? profile.assigned_floor ?? null;
  const normalizedUser = {
    id: profile.id,
    email: profile.email,
    full_name: profile.full_name,
    role: String(profile.role || '').toUpperCase(),
    floor_number: floorVal,
    assigned_floor: floorVal,
    room_start: profile.room_start || null,
    room_end: profile.room_end || null,
  };

  setToken(accessToken);
  return { user: normalizedUser, access_token: accessToken };
};

export const authService = {
  login: async (email, password) => {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail || !password) {
      throw new Error('Please enter both email and password.');
    }

    // 1. Prefer hardened FastAPI backend (5s timeout so sleeping Render never stalls login)
    try {
      const data = await apiClient('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: cleanEmail, password }),
        skipAuthRedirect: true,
        credentials: 'include',
        timeoutMs: 5000,
      });
      if (data?.access_token && data?.user) {
        setToken(data.access_token);
        return data;
      }
    } catch (backendErr) {
      const msg = String(backendErr?.message || '');
      // Surface explicit lockout/credential rejections from the backend immediately
      if (msg.toLowerCase().includes('locked') || msg.toLowerCase().includes('deactivated')) {
        throw backendErr;
      }
      if (msg.toLowerCase().includes('invalid email or password')) {
        throw new Error('Invalid email or password.');
      }
      // Backend unreachable (e.g., Render sleeping): fall through to real Supabase Auth
    }

    // 2. Fallback strictly verifies real password against Supabase Auth (`auth.users`)
    return loginViaSupabaseAuth(cleanEmail, password);
  },

  register: async () => {
    // Public leader self-registration is intentionally disabled to prevent privilege escalation.
    throw new Error('Leader accounts can only be provisioned by an administrator.');
  },

  forgotPassword: async (email) => {
    const cleanEmail = String(email || '').trim().toLowerCase();
    try {
      return await apiClient('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: cleanEmail }),
        skipAuthRedirect: true,
      });
    } catch {
      if (SUPABASE_URL && SUPABASE_ANON_KEY) {
        await fetch(`${SUPABASE_URL}/auth/v1/recover`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: SUPABASE_ANON_KEY,
          },
          body: JSON.stringify({ email: cleanEmail }),
        }).catch(() => {});
      }
      return {
        message: 'If an account exists with this email, a password reset link has been sent.',
      };
    }
  },

  logout: () => {
    apiClient('/auth/logout', {
      method: 'POST',
      skipAuthRedirect: true,
      credentials: 'include',
    }).catch(() => {});
    removeToken();
    localStorage.removeItem('hs_current_user');
  },

  logoutAllDevices: async () => {
    try {
      const res = await apiClient('/auth/logout-all', {
        method: 'POST',
        credentials: 'include',
      });
      removeToken();
      localStorage.removeItem('hs_current_user');
      return res;
    } finally {
      removeToken();
      localStorage.removeItem('hs_current_user');
    }
  },
};
