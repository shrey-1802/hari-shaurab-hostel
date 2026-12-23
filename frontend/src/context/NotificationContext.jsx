import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { notificationService } from '../services/notificationService';
import { pushNotificationService } from '../services/pushNotificationService';
import { useAuth } from './AuthContext';

const NotificationContext = createContext();

const getNotificationsSignature = (list = []) =>
  list.map((n) => `${n.id}:${n.is_read ? 1 : 0}`).join('|');

export const NotificationProvider = ({ children }) => {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [toast, setToast] = useState(null);
  const lastSigRef = useRef('');
  const toastTimerRef = useRef(null);

  const fetchNotifications = useCallback(async () => {
    if (!user) {
      setNotifications([]);
      lastSigRef.current = '';
      return;
    }
    try {
      const data = await notificationService.getNotifications();
      const nextSig = getNotificationsSignature(data);
      if (nextSig !== lastSigRef.current) {
        lastSigRef.current = nextSig;
        setNotifications(data);
      }
    } catch (err) {
      console.error(err);
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      lastSigRef.current = '';
      return;
    }

    fetchNotifications();

    // Visibility-aware 45s polling (pauses when phone screen or browser tab is hidden)
    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchNotifications();
      }
    }, 45000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchNotifications();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [user, fetchNotifications]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const syncBirthdays = useCallback(async (students = [], currentUser = null) => {
    if (!students || students.length === 0) return;
    try {
      await notificationService.syncBirthdayNotifications(students, currentUser);
      await fetchNotifications();
    } catch (err) {
      console.error('Failed to sync birthday notifications:', err);
    }
  }, [fetchNotifications]);

  const showToast = useCallback((message, type = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, type, id: Date.now() });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 4000);
  }, []);

  const markAsRead = useCallback(async (id) => {
    await notificationService.markAsRead(id);
    setNotifications((prev) => {
      const next = prev.map((n) => (n.id === id ? { ...n, is_read: true } : n));
      lastSigRef.current = getNotificationsSignature(next);
      return next;
    });
  }, []);

  const markAllAsRead = useCallback(async () => {
    await notificationService.markAllAsRead();
    setNotifications((prev) => {
      const next = prev.map((n) => ({ ...n, is_read: true }));
      lastSigRef.current = getNotificationsSignature(next);
      return next;
    });
  }, []);

  const clearAll = useCallback(async () => {
    await notificationService.clearAll();
    lastSigRef.current = '';
    setNotifications([]);
  }, []);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  );

  const value = useMemo(() => ({
    notifications,
    unreadCount,
    markAsRead,
    markAllAsRead,
    clearAll,
    fetchNotifications,
    syncBirthdays,
    showToast,
    toast,
    pushNotificationService,
  }), [
    notifications,
    unreadCount,
    markAsRead,
    markAllAsRead,
    clearAll,
    fetchNotifications,
    syncBirthdays,
    showToast,
    toast,
  ]);

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => useContext(NotificationContext);

