import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { AuthProvider } from './context/AuthContext';
import { StudentProvider } from './context/StudentContext';
import { NotificationProvider } from './context/NotificationContext';
import { AppRoutes } from './routes/AppRoutes';
import { Toast } from './components/ui/Toast';

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    console.error('[AppErrorBoundary]', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] bg-[#F7F8FA] flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-3xl border border-gold-200 shadow-soft-lg p-6 text-center space-y-4">
            <h2 className="text-xl font-bold text-[#4A4A4A]">Something went wrong</h2>
            <p className="text-sm text-gray-500">
              A temporary display error occurred. Tap below to reload the portal.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-2xl bg-gold-500 hover:bg-gold-600 text-white font-semibold text-sm"
            >
              Reload Portal
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  return (
    <AppErrorBoundary>
      <MotionConfig reducedMotion="user">
        <BrowserRouter>
          <AuthProvider>
            <StudentProvider>
              <NotificationProvider>
                <AppRoutes />
                <Toast />
              </NotificationProvider>
            </StudentProvider>
          </AuthProvider>
        </BrowserRouter>
      </MotionConfig>
    </AppErrorBoundary>
  );
}

export default App;
