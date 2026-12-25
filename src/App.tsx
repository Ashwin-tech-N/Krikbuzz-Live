import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './contexts/AuthContext';
import { OfflineSyncProvider } from './contexts/OfflineSyncContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { AppLayout } from './layouts/AppLayout';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { LoadingPageSkeleton } from './components/common/StateFeedback';

const HomePage = lazy(() =>
  import('./pages/HomePage').then((mod) => ({ default: mod.HomePage })),
);
const MatchCentrePage = lazy(() =>
  import('./pages/MatchCentrePage').then((mod) => ({ default: mod.MatchCentrePage })),
);
const PredictionsPage = lazy(() =>
  import('./pages/PredictionsPage').then((mod) => ({ default: mod.PredictionsPage })),
);
const LeaderboardPage = lazy(() =>
  import('./pages/LeaderboardPage').then((mod) => ({ default: mod.LeaderboardPage })),
);
const FanChatPage = lazy(() =>
  import('./pages/FanChatPage').then((mod) => ({ default: mod.FanChatPage })),
);
const AskMatchPage = lazy(() =>
  import('./pages/AskMatchPage').then((mod) => ({ default: mod.AskMatchPage })),
);
const AuthPage = lazy(() =>
  import('./pages/AuthPage').then((mod) => ({ default: mod.AuthPage })),
);
const OfflineScorecardPage = lazy(() =>
  import('./pages/OfflineScorecardPage').then((mod) => ({
    default: mod.OfflineScorecardPage,
  })),
);
const NotificationsPage = lazy(() =>
  import('./pages/NotificationsPage').then((mod) => ({
    default: mod.NotificationsPage,
  })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
}

function NotFoundPage() {
  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-24 text-center space-y-4">
      <p className="kb-kicker">404</p>
      <h1 className="text-3xl font-extrabold tracking-tight text-kb-text">
        Page not found
      </h1>
      <p className="text-sm text-kb-muted max-w-md mx-auto">
        The match or page you requested could not be found. Return to live scores.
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

export default function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <OfflineSyncProvider>
            <BrowserRouter>
            <ScrollToTop />
            <Suspense fallback={<LoadingPageSkeleton />}>
              <Routes>
                <Route path="/login" element={<AuthPage mode="login" />} />
                <Route path="/signup" element={<AuthPage mode="signup" />} />

                <Route element={<AppLayout />}>
                  <Route index element={<HomePage />} />
                  <Route path="/match/:matchId" element={<MatchCentrePage />} />
                  <Route path="/match" element={<MatchCentrePage />} />
                  <Route
                    path="/predictions"
                    element={
                      <ProtectedRoute>
                        <PredictionsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="/leaderboard" element={<LeaderboardPage />} />
                  <Route
                    path="/chat"
                    element={
                      <ProtectedRoute>
                        <FanChatPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/ask"
                    element={
                      <ProtectedRoute>
                        <AskMatchPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/notifications"
                    element={
                      <ProtectedRoute>
                        <NotificationsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="/offline" element={<OfflineScorecardPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Route>
              </Routes>
            </Suspense>
          </BrowserRouter>
          </OfflineSyncProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
