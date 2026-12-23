import React, { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import { LandingPage } from '../pages/LandingPage';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { ProtectedRoute } from './ProtectedRoute';
import { RoleRoute } from './RoleRoute';

// Lazy-load secondary routes so mobile devices download only the active page.
const Login = lazy(() => import('../pages/auth/Login').then((m) => ({ default: m.Login })));
const ForgotPassword = lazy(() => import('../pages/auth/ForgotPassword').then((m) => ({ default: m.ForgotPassword })));
const DashboardPage = lazy(() => import('../pages/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const StudentList = lazy(() => import('../pages/students/StudentList').then((m) => ({ default: m.StudentList })));
const StudentProfile = lazy(() => import('../pages/students/StudentProfile').then((m) => ({ default: m.StudentProfile })));
const AddStudent = lazy(() => import('../pages/students/AddStudent').then((m) => ({ default: m.AddStudent })));
const EditStudent = lazy(() => import('../pages/students/EditStudent').then((m) => ({ default: m.EditStudent })));
const BirthdayDashboard = lazy(() => import('../pages/birthdays/BirthdayDashboard').then((m) => ({ default: m.BirthdayDashboard })));
const NotificationCenter = lazy(() => import('../pages/notifications/NotificationCenter').then((m) => ({ default: m.NotificationCenter })));
const Settings = lazy(() => import('../pages/settings/Settings').then((m) => ({ default: m.Settings })));
const SecurityDashboard = lazy(() => import('../pages/security/SecurityDashboard').then((m) => ({ default: m.SecurityDashboard })));
const StudentSelfRegistrationPage = lazy(() =>
  import('../pages/registration/StudentSelfRegistrationPage').then((m) => ({ default: m.StudentSelfRegistrationPage }))
);
const NotFound = lazy(() => import('../pages/NotFound').then((m) => ({ default: m.NotFound })));

const RouteFallback = () => (
  <div className="min-h-[50dvh] w-full flex items-center justify-center p-6">
    <div className="w-9 h-9 rounded-full border-4 border-gold-200 border-t-gold-500 animate-spin" aria-label="Loading" />
  </div>
);

export const AppRoutes = () => {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        {/* Public Pages */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/register/:token" element={<StudentSelfRegistrationPage />} />

        {/* Protected Leader & Admin Routes */}
        <Route element={<ProtectedRoute />}>
          <Route element={<DashboardLayout />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/students" element={<StudentList />} />
            <Route path="/student/:id" element={<StudentProfile />} />
            <Route path="/add-student" element={<AddStudent />} />
            <Route path="/edit-student/:id" element={<EditStudent />} />
            <Route path="/birthdays" element={<BirthdayDashboard />} />
            <Route path="/notifications" element={<NotificationCenter />} />
            <Route path="/profile" element={<Settings />} />
            <Route path="/settings" element={<Settings />} />

            {/* Main Leader Only Security & Audit Log Dashboard */}
            <Route element={<RoleRoute allowedRoles={['MAIN_LEADER']} />}>
              <Route path="/security" element={<SecurityDashboard />} />
            </Route>
          </Route>
        </Route>

        {/* Custom 404 Not Found */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
};
