import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import type { UserRole } from '../../types';
import { LoadingPageSkeleton } from '../common/StateFeedback';

interface ProtectedRouteProps {
  children: ReactNode;
  requiredRole?: UserRole;
}

export function ProtectedRoute({ children, requiredRole }: ProtectedRouteProps) {
  const { isAuthenticated, isLoading, user } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <LoadingPageSkeleton />;
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (requiredRole && user.role !== requiredRole) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-24 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-sm border border-kb-live/40 bg-kb-live/10 flex items-center justify-center text-kb-live">
          <ShieldAlert className="w-5 h-5" aria-hidden="true" />
        </div>
        <p className="kb-kicker text-kb-live">403 Forbidden</p>
        <h1 className="text-3xl font-extrabold tracking-tight text-kb-text">
          Access restricted
        </h1>
        <p className="text-sm text-kb-muted max-w-md mx-auto">
          Your account role ({user.role}) does not have permission to view this section.
        </p>
        <div className="pt-2">
          <Link
            to="/"
            className="inline-flex items-center justify-center px-6 py-2.5 rounded-sm bg-kb-accent text-xs font-semibold uppercase tracking-[0.06em] text-white hover:bg-kb-accent-hover transition-colors"
          >
            Return to Matches
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
