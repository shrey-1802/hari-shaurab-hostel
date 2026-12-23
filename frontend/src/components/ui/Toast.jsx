import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react';
import { useNotifications } from '../../context/NotificationContext';

export const Toast = () => {
  const { toast } = useNotifications();

  if (!toast) return null;

  const icons = {
    success: <CheckCircle2 className="w-5 h-5 text-green-500" />,
    warning: <AlertTriangle className="w-5 h-5 text-amber-500" />,
    error: <XCircle className="w-5 h-5 text-red-500" />,
    info: <Info className="w-5 h-5 text-gold-500" />,
  };

  return (
    <div className="fixed bottom-20 lg:bottom-6 left-4 right-4 sm:left-auto sm:right-6 z-50 pointer-events-none flex justify-center sm:justify-end">
      <AnimatePresence>
        <motion.div
          key={toast.id}
          initial={{ opacity: 0, y: 16, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.96 }}
          transition={{ duration: 0.18 }}
          className="pointer-events-auto flex items-center gap-3 bg-white px-4 sm:px-5 py-3.5 sm:py-4 rounded-2xl shadow-soft-lg border border-gold-200 text-sm font-medium text-[#4A4A4A] w-full max-w-md"
        >
          {icons[toast.type] || icons.info}
          <span className="flex-1">{toast.message}</span>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
