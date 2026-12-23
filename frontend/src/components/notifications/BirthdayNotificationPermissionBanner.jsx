import React, { useState, useEffect } from 'react';
import { Bell, X, Cake } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStudents } from '../../context/StudentContext';
import { useNotifications } from '../../context/NotificationContext';
import { pushNotificationService } from '../../services/pushNotificationService';
import { notificationService } from '../../services/notificationService';

const DISMISS_KEY = 'hs_bday_notif_prompt_dismissed_v1';

/**
 * One-time browser notification permission prompt for Main Leaders & Wing Leaders.
 * WHY: Modern browsers block Notification.requestPermission() unless triggered by
 * a real user click/tap. Once granted, leaders automatically receive alerts
 * 1 day before (tomorrow) and on the student's birthday (today).
 */
export const BirthdayNotificationPermissionBanner = () => {
  const { user, isMainLeader } = useAuth();
  const { visibleStudents, students } = useStudents();
  const { showToast, fetchNotifications } = useNotifications();
  const [visible, setVisible] = useState(false);
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    if (!user || typeof window === 'undefined' || !('Notification' in window)) {
      setVisible(false);
      return;
    }
    const alreadyDismissed = localStorage.getItem(DISMISS_KEY) === 'true';
    const isDefault = Notification.permission === 'default';
    setVisible(isDefault && !alreadyDismissed);
  }, [user]);

  if (!visible) return null;

  const handleEnable = async () => {
    setRequesting(true);
    try {
      const res = await pushNotificationService.requestPermission(user?.email || '');
      if (res.success) {
        localStorage.setItem(DISMISS_KEY, 'true');
        setVisible(false);
        showToast('Birthday alerts enabled! You will be notified 1 day before and on each birthday.', 'success');

        // Immediately sync today's and tomorrow's birthday alerts for this leader's scope
        const scoped = isMainLeader ? students : visibleStudents;
        await notificationService.syncBirthdayNotifications(scoped, user);
        await fetchNotifications();
      } else if (res.status === 'denied') {
        localStorage.setItem(DISMISS_KEY, 'true');
        setVisible(false);
        showToast('Browser notifications are blocked. You can enable them later in browser settings.', 'info');
      }
    } finally {
      setRequesting(false);
    }
  };

  const handleDismiss = () => {
    localStorage.setItem(DISMISS_KEY, 'true');
    setVisible(false);
  };

  return (
    <div className="mb-4 sm:mb-6 rounded-2xl bg-gradient-to-r from-amber-50 via-gold-50 to-white border border-gold-300 shadow-soft-sm p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-start gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-gold-500 text-white flex items-center justify-center shrink-0 shadow-sm">
          <Cake className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <h4 className="text-sm font-extrabold text-[#4A4A4A]">
            Enable Birthday Notifications (One-Time Setup)
          </h4>
          <p className="text-xs text-gray-600 mt-0.5 leading-relaxed">
            Allow browser alerts once so you get notified <strong>1 day before</strong> and <strong>on the day</strong> of{' '}
            {isMainLeader ? 'any student’s' : 'your allotted wing students’'} birthday.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
        <button
          type="button"
          onClick={handleEnable}
          disabled={requesting}
          className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gold-500 hover:bg-gold-600 text-white text-xs font-bold shadow-sm transition-all disabled:opacity-60"
        >
          <Bell className="w-3.5 h-3.5 shrink-0" />
          <span>{requesting ? 'Enabling...' : 'Allow Notifications'}</span>
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss notification prompt"
          className="p-2 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
