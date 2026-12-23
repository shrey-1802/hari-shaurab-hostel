import { API_BASE_URL } from '../utils/constants';

// Token helpers
const TOKEN_KEY = 'hs_auth_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);
export const removeToken = () => localStorage.removeItem(TOKEN_KEY);

const isPublicRoute = () => {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname || '/';
  return (
    path === '/' ||
    path === '/login' ||
    path === '/forgot-password' ||
    path.startsWith('/register/')
  );
};

/**
 * Universal Fetch Client configured for Backend API
 */
export const apiClient = async (endpoint, options = {}) => {
  const { skipAuthRedirect = false, headers: customHeaders, timeoutMs = 15000, ...fetchOptions } = options;
  const token = getToken();
  
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...customHeaders,
  };

  const url = endpoint.startsWith('http') ? endpoint : `${API_BASE_URL}${endpoint}`;
  const controller = new AbortController();
  const timeoutId = timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const response = await fetch(url, {
      ...fetchOptions,
      headers,
      signal: fetchOptions.signal || controller.signal,
    });

    if (response.status === 401) {
      removeToken();
      // Never redirect unauthenticated visitors away from public pages (e.g. /register/:token)
      if (!skipAuthRedirect && !isPublicRoute()) {
        window.location.href = '/login';
      }
    }

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(data?.detail || data?.message || `Request failed with status ${response.status}`);
    }

    return data;
  } catch (error) {
    // If backend on Render is offline/sleeping or mock fallback is enabled
    console.warn(`[API Client Warning] Request to ${url} failed:`, error.message);
    throw error;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
};
