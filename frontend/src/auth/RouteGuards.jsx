import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useLanguage } from '../i18n/useLanguage.js';
import { useAuth } from './useAuth.js';

function AuthLoading() {
  const { t } = useLanguage();
  return (
    <main className="auth-loading" role="status">
      {t('auth.checkingSession', 'Checking your session…')}
    </main>
  );
}

export function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <AuthLoading />;
  }

  if (status !== 'authenticated') {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}

export function CapabilityRoute({ capability }) {
  const { user } = useAuth();

  if (!user?.capabilities?.includes(capability)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}

export function PublicRoute() {
  const { status } = useAuth();

  if (status === 'loading') {
    return <AuthLoading />;
  }

  if (status === 'authenticated') {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}
