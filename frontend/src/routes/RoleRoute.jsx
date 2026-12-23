import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export const RoleRoute = ({ allowedRoles = [] }) => {
  const { user } = useAuth();
  const normalizedRole = String(user?.role || '').toUpperCase();
  const normalizedAllowed = allowedRoles.map((r) => String(r).toUpperCase());

  if (!user || !normalizedAllowed.includes(normalizedRole)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
};
